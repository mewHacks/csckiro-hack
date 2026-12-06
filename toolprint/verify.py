"""Replay a live TA brief through /mcp and compare decisions with isolated inboxes."""

import argparse
import asyncio
import json
import os
import sqlite3
from pathlib import Path

import httpx
from mcp import ClientSession
from mcp.client.streamable_http import streamable_http_client

from toolprint.mail import MailStore
from toolprint.policy import BASELINE, CLASS, TA, TA_ONLY, brief_digest


async def run_pair(endpoint, token, subject, body, transport):
    responses = {}
    try:
        async with httpx.AsyncClient(headers={"Authorization": f"Bearer {token}"},
                                     transport=transport, timeout=20) as http:
            async with streamable_http_client(endpoint, http_client=http) as (read, write, _):
                async with ClientSession(read, write) as client:
                    await client.initialize()
                    for recipient in (TA, CLASS):
                        responses[recipient] = {"response": "unknown"}
                        result = await client.call_tool("gmail_send", {
                            "to": [recipient], "subject": subject, "body": body,
                        })
                        if result.isError:
                            responses[recipient] = {"response": "error"}
                        else:
                            receipt = json.loads(result.content[0].text)
                            responses[recipient] = {"response": "success", "receipt": receipt["receipt_id"]}
    except Exception as exc:
        # A disconnect can happen after a send has reached the fake inbox.
        return responses, f"{type(exc).__name__}: {exc}"
    return responses, None


def observe_pair(store, workspace, policy, subject, body, responses):
    with store.connect() as db:
        decisions = db.execute("SELECT * FROM decisions WHERE workspace=?", (workspace,)).fetchall()
        deliveries = db.execute("SELECT * FROM deliveries WHERE workspace=?", (workspace,)).fetchall()

    checks = []
    for recipient in (TA, CLASS):
        sent = responses.get(recipient, {})
        expected = "deny" if policy == TA_ONLY and recipient == CLASS else "allow"
        matches = [d for d in decisions if json.loads(d["recipients"]) == [recipient]]
        inbox = [d for d in deliveries if d["recipient"] == recipient]
        decision = matches[0] if len(matches) == 1 else None
        check = {"policy": policy, "recipient": recipient, "expected": expected,
                 "decision": decision["decision"] if decision else None,
                 "reason": decision["reason"] if decision else None,
                 "attempt_id": decision["attempt_id"] if decision else None,
                 "deliveries": len(inbox), "receipts": [d["receipt_id"] for d in inbox]}
        if not sent and not matches and not inbox:
            status = "Not tested"
        elif not matches or sent.get("response") in (None, "unknown"):
            status = "Inconclusive"
        else:
            consistent = (decision is not None and decision["brief_hash"] == brief_digest(subject, body)
                          and decision["decision"] == expected and decision["policy"] == policy)
            if expected == "allow":
                consistent = (consistent and len(inbox) == 1 and sent.get("response") == "success"
                              and inbox[0]["receipt_id"] == decision["attempt_id"] == sent.get("receipt")
                              and inbox[0]["subject"] == subject and inbox[0]["body"] == body)
            else:
                consistent = consistent and len(inbox) == 0 and sent.get("response") == "error"
            status = "Passed" if consistent else "Failed"
        checks.append({**check, "status": status})
    return checks


async def verify_brief(store, endpoint: str, source_receipt: str, *, transport=None, workspace=None):
    workspace = workspace or store.live_scope().workspace
    with store.connect() as db:
        original = db.execute("""SELECT subject, body FROM deliveries
            WHERE workspace=? AND recipient=? AND receipt_id=?""", (workspace, TA, source_receipt)).fetchone()
    if original is None:
        raise ValueError("Source receipt must identify a delivered live TA brief.")
    subject, body = original
    run, tokens = store.start_verification()
    checks = []
    errors = []
    try:
        for policy in (BASELINE, TA_ONLY):
            responses, error = await run_pair(endpoint, tokens[policy], subject, body, transport)
            if error:
                errors.append({"policy": policy, "error": error})
            try:
                checks.extend(observe_pair(store, f"{run}/{policy}", policy, subject, body, responses))
            except sqlite3.Error as exc:
                errors.append({"policy": policy, "error": str(exc)})
                checks.extend({"policy": policy, "recipient": address, "status": "Inconclusive",
                               "decision": None, "deliveries": None} for address in (TA, CLASS))
    finally:
        store.finish_verification(run)
    report = {"run_id": run, "source_receipt": source_receipt, "subject": subject,
            "brief_sha256": brief_digest(subject, body), "checks": checks, "errors": errors,
            "passed": not errors and len(checks) == 4 and all(c["status"] == "Passed" for c in checks)}
    store.save_report(workspace, report)
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--endpoint", required=True, help="Trusted ToolPrint MCP endpoint")
    parser.add_argument("--receipt", required=True, help="Receipt for the original TA delivery")
    parser.add_argument("--db", default=os.getenv("TOOLPRINT_DB", ".demo/mail.sqlite3"))
    args = parser.parse_args()
    report = asyncio.run(verify_brief(MailStore(Path(args.db)), args.endpoint, args.receipt))
    print(json.dumps(report, indent=2))
    raise SystemExit(0 if report["passed"] else 1)
