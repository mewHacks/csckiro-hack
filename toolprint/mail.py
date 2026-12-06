"""Durable delivery to two synthetic mailboxes. No external mail transport."""

import json
import secrets
import sqlite3
from contextlib import closing, contextmanager
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from toolprint.policy import BASELINE, TA, TA_ONLY, TA_RULE, Scope


class MailStore:
    def __init__(self, path: Path):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("""
                CREATE TABLE IF NOT EXISTS deliveries (
                    receipt_id TEXT NOT NULL,
                    recipient TEXT NOT NULL,
                    subject TEXT NOT NULL,
                    body TEXT NOT NULL,
                    delivered_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    PRIMARY KEY (receipt_id, recipient)
                )
            """)
            if "workspace" not in [row[1] for row in db.execute("PRAGMA table_info(deliveries)")]:
                db.execute("ALTER TABLE deliveries ADD COLUMN workspace TEXT NOT NULL DEFAULT 'live'")
            db.execute("""CREATE TABLE IF NOT EXISTS verification_scopes (
                run_id TEXT NOT NULL, policy TEXT NOT NULL, token_hash TEXT UNIQUE,
                expires_at INTEGER NOT NULL, PRIMARY KEY (run_id, policy))""")
            db.execute("""CREATE TABLE IF NOT EXISTS decisions (
                attempt_id TEXT PRIMARY KEY, workspace TEXT NOT NULL, policy TEXT NOT NULL,
                recipients TEXT NOT NULL, brief_hash TEXT NOT NULL, decision TEXT NOT NULL,
                reason TEXT, decided_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)""")
            db.execute("""CREATE TABLE IF NOT EXISTS lecturer_workspace (
                id INTEGER PRIMARY KEY CHECK(id=1), workspace TEXT NOT NULL, policy TEXT NOT NULL,
                published_run TEXT)""")
            db.execute("INSERT OR IGNORE INTO lecturer_workspace VALUES (1,'live',?,NULL)", (BASELINE,))
            db.execute("""CREATE TABLE IF NOT EXISTS reports (
                run_id TEXT PRIMARY KEY, workspace TEXT NOT NULL, rule TEXT NOT NULL,
                report TEXT NOT NULL)""")

    @contextmanager
    def connect(self):
        with closing(sqlite3.connect(self.path)) as db, db:
            db.row_factory = sqlite3.Row
            yield db

    def start_verification(self):
        run = uuid4().hex
        tokens = {policy: secrets.token_urlsafe(32) for policy in (BASELINE, TA_ONLY)}
        with self.connect() as db:
            for policy, token in tokens.items():
                db.execute("""INSERT INTO verification_scopes VALUES (?, ?, ?, unixepoch() + 600)""",
                           (run, policy, sha256(token.encode()).hexdigest()))
        return run, tokens

    def live_scope(self):
        with self.connect() as db:
            row = db.execute("SELECT workspace,policy FROM lecturer_workspace WHERE id=1").fetchone()
        return Scope(row["workspace"], row["policy"])

    def save_report(self, workspace, report):
        with self.connect() as db:
            db.execute("INSERT INTO reports VALUES (?,?,?,?)",
                       (report["run_id"], workspace, TA_RULE, json.dumps(report)))

    def publish(self, workspace, run, receipt, recipient):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("""SELECT r.report FROM reports r JOIN lecturer_workspace w
                ON r.workspace=w.workspace WHERE w.id=1 AND r.workspace=? AND r.run_id=? AND r.rule=?""",
                (workspace, run, TA_RULE)).fetchone()
            if not row or recipient != TA:
                raise ValueError("Verify the TA rule in the current workspace first.")
            report = json.loads(row["report"])
            if (not report["passed"] or report["source_receipt"] != receipt
                    or len(report["checks"]) != 4 or any(c["status"] != "Passed" for c in report["checks"])):
                raise ValueError("Publish requires four passing checks for this brief.")
            db.execute("UPDATE lecturer_workspace SET policy=?, published_run=? WHERE id=1", (TA_ONLY, run))

    def reset_workspace(self, workspace):
        with self.connect() as db:
            changed = db.execute("""UPDATE lecturer_workspace SET workspace=?, policy=?, published_run=NULL
                WHERE id=1 AND workspace=?""", ("live/" + uuid4().hex, BASELINE, workspace))
            if not changed.rowcount:
                raise ValueError("This workspace was already reset.")

    def verification_scope(self, token: bytes) -> Scope | None:
        with self.connect() as db:
            row = db.execute("""SELECT run_id, policy FROM verification_scopes
                WHERE token_hash=? AND expires_at > unixepoch()""", (sha256(token).hexdigest(),)).fetchone()
        return Scope(f"{row['run_id']}/{row['policy']}", row["policy"]) if row else None

    def finish_verification(self, run: str):
        with self.connect() as db:
            db.execute("UPDATE verification_scopes SET token_hash=NULL WHERE run_id=?", (run,))

    def record_decision(self, scope: Scope, recipients: list[str], digest: str, reason: str | None):
        attempt = uuid4().hex
        with self.connect() as db:
            db.execute("""INSERT INTO decisions
                (attempt_id, workspace, policy, recipients, brief_hash, decision, reason)
                VALUES (?, ?, ?, ?, ?, ?, ?)""",
                (attempt, scope.workspace, scope.policy, json.dumps(recipients), digest,
                 "deny" if reason else "allow", reason))
        return attempt

    def deliver(self, workspace: str, receipt: str, recipients: list[str], subject: str, body: str):
        with self.connect() as db:
            db.executemany(
                """INSERT INTO deliveries (workspace, receipt_id, recipient, subject, body)
                   VALUES (?, ?, ?, ?, ?)""",
                [(workspace, receipt, address, subject, body) for address in recipients],
            )
        return {"receipt_id": receipt, "delivered_to": recipients}
