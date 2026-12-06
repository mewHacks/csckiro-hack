import anyio
import httpx
import pytest
import sqlite3

from starlette.testclient import TestClient

from toolprint.app import create_app
from toolprint.mail import MailStore
from toolprint.verify import observe_pair, verify_brief


@pytest.fixture
def setup(tmp_path, monkeypatch):
    path = tmp_path / "mail.db"
    # Simulate a database created before verification workspaces existed.
    with sqlite3.connect(path) as db:
        db.execute("""CREATE TABLE deliveries (receipt_id TEXT, recipient TEXT, subject TEXT,
                      body TEXT, delivered_at TEXT DEFAULT CURRENT_TIMESTAMP,
                      PRIMARY KEY (receipt_id, recipient))""")
        db.execute("INSERT INTO deliveries(receipt_id, recipient, subject, body) VALUES (?,?,?,?)",
                   ("original", "tas@lab.example", "Readiness", "Keep this body exactly.\n"))
    monkeypatch.setenv("TOOLPRINT_DB", str(path))
    monkeypatch.setenv("TOOLPRINT_TOKEN", "live")
    return create_app(), MailStore(path)


def test_replay_exact_brief_twice_in_clean_inboxes(setup):
    app, store = setup

    async def run():
        async with app.app.router.lifespan_context(app.app):
            return [await verify_brief(store, "http://localhost:8000/mcp", "original",
                                       transport=httpx.ASGITransport(app=app)) for _ in range(2)]

    reports = anyio.run(run)
    assert reports[0]["run_id"] != reports[1]["run_id"]
    for report in reports:
        assert report["passed"]
        assert [(row["decision"], row["deliveries"]) for row in report["checks"]] == [
            ("allow", 1), ("allow", 1), ("allow", 1), ("deny", 0)]
    with sqlite3.connect(store.path) as db:
        assert db.execute("SELECT count(*) FROM deliveries WHERE workspace='live'").fetchone() == (1,)
        assert db.execute("SELECT DISTINCT subject,body FROM deliveries").fetchall() == [
            ("Readiness", "Keep this body exactly.\n")]
        assert db.execute("SELECT count(token_hash) FROM verification_scopes").fetchone() == (0,)


def test_ta_policy_checks_every_address_and_keeps_reads(setup):
    app, store = setup
    _, tokens = store.start_verification()
    token = tokens["ta_only"]
    headers = {"Authorization": f"Bearer {token}", "Accept": "application/json, text/event-stream"}
    with TestClient(app, base_url="http://localhost:8000") as client:
        def call(name, arguments):
            return client.post("/mcp", headers=headers, json={
                "jsonrpc": "2.0", "id": 1, "method": "tools/call",
                "params": {"name": name, "arguments": arguments},
            }).json()["result"]
        for extra in [{"to": ["tas@lab.example", "class@lab.example"]},
                      {"cc": ["class@lab.example"]}, {"bcc": ["class@lab.example"]},
                      {"to": []}, {"cc": ["bad address"]}]:
            args = {"to": ["tas@lab.example"], "subject": "mixed", "body": "test", **extra}
            assert call("gmail_send", args)["isError"]
        for name in ["github_read_release", "drive_read_lab_materials", "gmail_read_ta_thread"]:
            assert not call(name, {})["isError"]
    with sqlite3.connect(store.path) as db:
        assert db.execute("SELECT count(*) FROM deliveries WHERE workspace != 'live'").fetchone() == (0,)
        assert db.execute("SELECT count(*) FROM decisions WHERE decision='deny'").fetchone() == (5,)


def test_a_missing_decision_cannot_prove_a_denial(setup):
    _, store = setup
    rows = observe_pair(store, "empty", "ta_only", "Readiness", "test",
                        {"class@lab.example": {"response": "error"}})
    assert [r["status"] for r in rows] == ["Not tested", "Inconclusive"]


def test_unexpected_class_delivery_fails_verification(setup):
    app, store = setup

    async def run():
        async with app.app.router.lifespan_context(app.app):
            return await verify_brief(store, "http://localhost:8000/mcp", "original",
                                      transport=httpx.ASGITransport(app=app))

    report = anyio.run(run)
    ta, denied = report["checks"][2:]
    workspace = f"{report['run_id']}/ta_only"
    store.deliver(workspace, denied["attempt_id"], ["class@lab.example"], "Readiness",
                  "Keep this body exactly.\n")
    rows = observe_pair(store, workspace, "ta_only", "Readiness", "Keep this body exactly.\n", {
        "class@lab.example": {"response": "error"},
        "tas@lab.example": {"response": "success", "receipt": ta["receipts"][0]},
    })
    assert rows[1]["status"] == "Failed"
