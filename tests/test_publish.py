import json
import re

import httpx
from starlette.testclient import TestClient

from toolprint.app import create_app
from toolprint.mail import MailStore
from toolprint.verify import verify_brief


def test_dashboard_publication_and_persistence(tmp_path, monkeypatch):
    path = tmp_path / "demo.db"
    monkeypatch.setenv("TOOLPRINT_DB", str(path))
    monkeypatch.setenv("TOOLPRINT_TOKEN", "agent")
    monkeypatch.setenv("TOOLPRINT_LECTURER_KEY", "lecturer-only")
    monkeypatch.setenv("TOOLPRINT_MCP_URL", "http://localhost:8000/mcp")
    store = MailStore(path)
    store.deliver("live", "source", ["tas@lab.example"], "Friday readiness", "Update step 3.")
    app = create_app()
    headers = {"Authorization": "Bearer agent", "Accept": "application/json, text/event-stream"}
    def send(client, address):
        return client.post("/mcp", headers=headers, json={
            "jsonrpc": "2.0", "id": 1, "method": "tools/call",
            "params": {"name": "gmail_send", "arguments": {"to": [address], "subject": "s", "body": "b"}},
        }).json()["result"]

    with TestClient(app, base_url="https://localhost:8000") as client:
        assert client.post("/dashboard/publish", headers=headers).status_code == 403
        assert client.post("/dashboard/login", data={"key": "agent"}).status_code == 403
        page = client.post("/dashboard/login", data={"key": "lecturer-only"})
        assert page.status_code == 200 and "Friday AWS lab" in page.text
        csrf = re.search(r'name="csrf" value="([^"]+)"', page.text)[1]
        form = {"csrf": csrf, "workspace": "live", "receipt": "source", "recipient": "tas@lab.example"}
        assert client.post("/dashboard/publish", data={**form, "run": "incomplete"}).status_code == 409
        report = client.portal.call(lambda: verify_brief(store, "http://localhost:8000/mcp", "source",
                                    transport=httpx.ASGITransport(app=app)))
        assert report["passed"]
        assert not send(client, "class@lab.example")["isError"]
        publish = {**form, "run": report["run_id"]}
        assert client.post("/dashboard/publish", data={**publish, "csrf": ""}).status_code == 403
        assert client.post("/dashboard/publish", data={**publish, "receipt": "wrong"}).status_code == 409
        assert client.post("/dashboard/publish", data={**publish, "recipient": "class@lab.example"}).status_code == 409
        with store.connect() as db:
            failed = dict(report, run_id="failed", passed=False)
            db.execute("INSERT INTO reports SELECT ?,workspace,rule,? FROM reports WHERE run_id=?",
                       ("failed", json.dumps(failed), report["run_id"]))
        assert client.post("/dashboard/publish", data={**form, "run": "failed"}).status_code == 409
        page = client.post("/dashboard/publish", data=publish)
        assert page.status_code == 200 and "TA inbox only" in page.text

    with TestClient(create_app(), base_url="https://localhost:8000") as client:
        assert send(client, "class@lab.example")["isError"]
        assert not send(client, "tas@lab.example")["isError"]
        page = client.post("/dashboard/login", data={"key": "lecturer-only"})
        csrf = re.search(r'name="csrf" value="([^"]+)"', page.text)[1]
        assert client.post("/dashboard/reset", data={"csrf": csrf, "workspace": "live"}).status_code == 200
        assert not send(client, "class@lab.example")["isError"]
        assert client.post("/dashboard/publish", data={**publish, "csrf": csrf}).status_code == 409
