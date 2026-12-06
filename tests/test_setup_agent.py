import json
from io import BytesIO

import pytest
from starlette.testclient import TestClient

from toolprint.app import create_app

HEADERS = {"Authorization": "Bearer agent", "Accept": "application/json, text/event-stream"}
TA = "tas@lab.example"
CLASS = "class@lab.example"


@pytest.fixture
def setup_client(tmp_path, monkeypatch):
    monkeypatch.setenv("TOOLPRINT_DB", str(tmp_path / "setup.db"))
    monkeypatch.setenv("TOOLPRINT_TOKEN", "agent")
    monkeypatch.setenv("TOOLPRINT_LECTURER_KEY", "lecturer")
    monkeypatch.setenv("MOCHI_SETUP_MODEL", "model-test")
    monkeypatch.setenv("MOCHI_SETUP_API_KEY", "model-secret")
    with TestClient(create_app(), base_url="http://localhost:8000") as client:
        client.post("/dashboard/login", data={"key": "lecturer"})
        state = client.get("/api/workspace").json()
        yield client, {"csrf": state["csrf"], "workspace": state["workspace"]}


def rpc(client, method, **params):
    return client.post("/mcp", headers=HEADERS, json={
        "jsonrpc": "2.0", "id": 1, "method": method, "params": params,
    }).json()["result"]


def inventory(client):
    return {tool["name"] for tool in rpc(client, "tools/list")["tools"]}


def send(client, to=TA, **kwargs):
    return rpc(client, "tools/call", name="gmail_send",
               arguments={"to": [to], "subject": "Demo", "body": "Brief", **kwargs})


def model_reply(monkeypatch, result):
    from toolprint import setup_agent

    def respond(request, *, timeout):
        assert request.get_header("Authorization") == "Bearer model-secret"
        body = json.loads(request.data)
        assert body["model"] == "model-test"
        assert body["messages"][-1]["role"] == "user"
        return BytesIO(json.dumps({"choices": [{
            "message": {"content": json.dumps(result)}, "finish_reason": "stop",
        }]}).encode())

    monkeypatch.setattr(setup_agent, "urlopen", respond)


def recommend(client, form, workflow="Check release and email the TAs"):
    messages = [{"role": "user", "content": workflow}]
    return client.post("/dashboard/setup-recommend", data={**form, "messages": json.dumps(messages)})


def test_recommendation_changes_nothing_until_approval(setup_client, monkeypatch):
    client, form = setup_client
    expected = {"github_read_release", "gmail_send"}
    assert {"slack_read_lab_channel", "calendar_read_lab_schedule", "jira_read_lab_issues"} <= inventory(client)
    model_reply(monkeypatch, {
        "kind": "proposal", "message": "Use GitHub release details and send only to the TAs.",
        "tools": sorted(expected), "recipients": [TA],
    })

    proposal = recommend(client, form).json()["proposal"]
    assert "jira_read_lab_issues" in inventory(client)
    assert not send(client, CLASS)["isError"]
    assert client.post("/dashboard/setup-approve", data={**form, "approval": "tampered"}).status_code == 409
    approval = client.post("/dashboard/setup-approve", data={
        **form, "approval": proposal["approval"], "tools": "jira_read_lab_issues",
    })
    assert approval.is_success
    assert inventory(client) == expected
    assert rpc(client, "tools/call", name="jira_read_lab_issues")["isError"]
    assert send(client, CLASS)["isError"]
    assert send(client, cc=[CLASS])["isError"]
    assert send(client, bcc=[CLASS])["isError"]
    assert not send(client)["isError"]
    assert client.post("/dashboard/setup-approve",
                       data={**form, "approval": proposal["approval"]}).status_code == 409
    mail = client.get("/api/inbox").json()["messages"]
    assert len(mail) == 1
    assert client.post("/dashboard/create-project", data={**form, "name": "Other"}).is_success
    assert "jira_read_lab_issues" in inventory(client)
    assert not send(client, CLASS)["isError"]
    current = client.get("/api/workspace").json()
    assert client.post("/dashboard/use-project", data={**form, "workspace": current["workspace"],
                                                       "target": form["workspace"]}).is_success
    assert inventory(client) == expected


def test_clarification_and_invalid_proposals_do_not_change_access(setup_client, monkeypatch):
    client, form = setup_client
    before = inventory(client)
    model_reply(monkeypatch, {
        "kind": "question", "message": "Who should receive the brief?", "tools": [], "recipients": [],
    })
    assert recommend(client, form).json() == {"message": "Who should receive the brief?"}
    for tools, recipients in [
        (["unknown_tool"], []),
        (["gmail_send"], ["external@example.com"]),
        (["gmail_send"], []),
        (["github_read_release"], [TA]),
    ]:
        model_reply(monkeypatch, {
            "kind": "proposal", "message": "I recommend these tools.", "tools": tools, "recipients": recipients,
        })
        assert recommend(client, form).status_code == 502
    assert inventory(client) == before


def test_read_only_approval_removes_send_access(setup_client, monkeypatch):
    client, form = setup_client
    model_reply(monkeypatch, {
        "kind": "proposal", "message": "Read the lab schedule.", "tools": ["calendar_read_lab_schedule"],
        "recipients": [],
    })
    proposal = recommend(client, form, "Check when the lab starts").json()["proposal"]
    assert client.post("/dashboard/setup-approve", data={**form, "approval": proposal["approval"]}).is_success
    assert inventory(client) == {"calendar_read_lab_schedule"}
    assert not rpc(client, "tools/call", name="calendar_read_lab_schedule")["isError"]
    assert send(client)["isError"]

    with TestClient(create_app(), base_url="http://localhost:8000") as restarted:
        assert inventory(restarted) == {"calendar_read_lab_schedule"}
        assert send(restarted)["isError"]


def test_approval_is_bound_to_session_and_policy_version(setup_client, monkeypatch):
    client, form = setup_client
    model_reply(monkeypatch, {
        "kind": "proposal", "message": "Read the lab schedule.",
        "tools": ["calendar_read_lab_schedule"], "recipients": [],
    })
    first = recommend(client, form).json()["proposal"]["approval"]
    assert client.post("/dashboard/setup-approve", data={**form, "csrf": "", "approval": first}).status_code == 403
    assert client.post("/dashboard/preset", data={**form, "enabled": "off"}).is_success
    assert client.post("/dashboard/setup-approve", data={**form, "approval": first}).status_code == 409

    second = recommend(client, form).json()["proposal"]["approval"]
    client.post("/dashboard/login", data={"key": "lecturer"})
    new_csrf = client.get("/api/workspace").json()["csrf"]
    assert client.post("/dashboard/setup-approve",
                       data={**form, "csrf": new_csrf, "approval": second}).status_code == 409
    assert "calendar_read_lab_schedule" in inventory(client)
    assert "jira_read_lab_issues" in inventory(client)


def test_missing_model_preserves_defaults(setup_client, monkeypatch):
    client, form = setup_client
    monkeypatch.delenv("MOCHI_SETUP_MODEL")
    assert client.get("/api/workspace").json()["setup_model_ready"] is False
    assert recommend(client, form).status_code == 503
    assert len(inventory(client)) == 7
