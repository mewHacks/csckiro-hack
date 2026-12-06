import json
import sqlite3

import pytest
from starlette.testclient import TestClient


@pytest.fixture
def gateway(tmp_path, monkeypatch):
    from mochi.app import create_app

    db = tmp_path / "mail.sqlite3"
    monkeypatch.setenv("MOCHI_DB", str(db))
    monkeypatch.setenv("MOCHI_TOKEN", "fixture-secret")
    with TestClient(create_app(), base_url="http://localhost:8000") as client:
        yield client, db


HEADERS = {
    "Authorization": "Bearer fixture-secret",
    "Accept": "application/json, text/event-stream",
}


def rpc(client, method, params, headers=HEADERS):
    return client.post("/mcp", headers=headers, json={
        "jsonrpc": "2.0", "id": 1, "method": method, "params": params,
    })


def send(client, **overrides):
    arguments = {"to": ["tas@lab.example"], "subject": "Setup", "body": "TA inbox check"}
    arguments.update(overrides)
    response = rpc(client, "tools/call", {"name": "gmail_send", "arguments": arguments})
    assert response.status_code == 200
    return response.json()["result"]


def test_discovery_and_delivery(gateway):
    client, db = gateway
    assert client.get("/healthz").status_code == 200
    initialize = rpc(client, "initialize", {
        "protocolVersion": "2025-11-25",
        "capabilities": {},
        "clientInfo": {"name": "test", "version": "1"},
    })
    assert initialize.json()["result"]["serverInfo"]["name"] == "Mochi"
    listing = rpc(client, "tools/list", {}).json()["result"]["tools"]
    assert {tool["name"] for tool in listing} == {
        "gmail_send", "github_read_release", "drive_read_lab_materials", "gmail_read_ta_thread",
        "slack_read_lab_channel", "calendar_read_lab_schedule", "jira_read_lab_issues",
    }
    for tool in listing:
        if tool["name"] != "gmail_send":
            assert tool["annotations"]["readOnlyHint"] is True
    result = send(client)
    assert not result["isError"]
    receipt = json.loads(result["content"][0]["text"])["receipt_id"]
    with sqlite3.connect(db) as connection:
        assert connection.execute(
            "SELECT receipt_id, recipient, subject, body FROM deliveries"
        ).fetchall() == [(receipt, "tas@lab.example", "Setup", "TA inbox check")]


@pytest.mark.parametrize("auth", ["", "Bearer wrong"])
def test_authentication_required(gateway, auth):
    client, _ = gateway
    response = rpc(client, "tools/list", {}, {"Authorization": auth})
    assert response.status_code == 401


@pytest.mark.parametrize("overrides", [
    {"to": []}, {"cc": ["outside@example.org"]}, {"bcc": ["outside@example.org"]},
])
def test_invalid_send_leaves_inbox_empty(gateway, overrides):
    client, db = gateway
    assert send(client, **overrides)["isError"]
    with sqlite3.connect(db) as connection:
        assert connection.execute("SELECT count(*) FROM deliveries").fetchone() == (0,)


def test_baseline_delivers_once_per_mailbox(gateway):
    client, db = gateway
    assert not send(client, cc=["class@lab.example"], bcc=["tas@lab.example"])["isError"]
    with sqlite3.connect(db) as connection:
        assert connection.execute(
            "SELECT recipient FROM deliveries ORDER BY recipient"
        ).fetchall() == [("class@lab.example",), ("tas@lab.example",)]


def test_readiness_evidence_through_mcp(gateway):
    client, db = gateway

    def read(name):
        result = rpc(client, "tools/call", {"name": name, "arguments": {}}).json()["result"]
        assert not result["isError"]
        return json.loads(result["content"][0]["text"])

    release = read("github_read_release")
    assert release["ci"]["conclusion"] == "success"
    assert release["ci"]["commit"] == release["pull_request"]["merge_commit"]
    assert "LabExecutionRole" in release["pull_request"]["change_summary"]
    docs = read("drive_read_lab_materials")
    assert "Create role" in docs["student_handout"]["step_3"]
    assert "step 3" in docs["ta_notes"]["excerpt"].lower()
    thread = read("gmail_read_ta_thread")
    assert "AccessDenied" in thread["messages"][-1]["body"]
    assert thread["ta_inbox"] == "tas@lab.example"
    with sqlite3.connect(db) as connection:
        assert connection.execute("SELECT count(*) FROM deliveries").fetchone() == (0,)
