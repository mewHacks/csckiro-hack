"""Durable delivery to two synthetic mailboxes. No external mail transport."""

import json
import secrets
import sqlite3
from contextlib import closing, contextmanager
from hashlib import sha256
from pathlib import Path
from uuid import uuid4

from mochi.policy import BASELINE, TA, TA_ONLY, TA_RULE, Scope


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
            db.execute("""CREATE TABLE IF NOT EXISTS projects (
                workspace TEXT PRIMARY KEY, name TEXT NOT NULL COLLATE NOCASE UNIQUE,
                policy TEXT NOT NULL, published_run TEXT, active INTEGER NOT NULL DEFAULT 0,
                setup_policy TEXT, policy_revision INTEGER NOT NULL DEFAULT 0)""")
            columns = {row["name"] for row in db.execute("PRAGMA table_info(projects)")}
            if "setup_policy" not in columns:
                db.execute("ALTER TABLE projects ADD COLUMN setup_policy TEXT")
            if "policy_revision" not in columns:
                db.execute("ALTER TABLE projects ADD COLUMN policy_revision INTEGER NOT NULL DEFAULT 0")
            db.execute("CREATE UNIQUE INDEX IF NOT EXISTS active_project ON projects(active) WHERE active=1")
            legacy = db.execute("SELECT type FROM sqlite_master WHERE name='lecturer_workspace'").fetchone()
            if legacy and legacy["type"] == "table":
                db.execute("""INSERT INTO projects (workspace,name,policy,published_run,active)
                    SELECT workspace,'Friday AWS lab',policy,published_run,1
                    FROM lecturer_workspace WHERE id=1""")
                db.execute("ALTER TABLE lecturer_workspace RENAME TO legacy_lecturer_workspace")
            if not db.execute("SELECT 1 FROM projects WHERE active=1").fetchone():
                db.execute("""INSERT INTO projects (workspace,name,policy,active)
                    VALUES ('live','Friday AWS lab',?,1)""", (BASELINE,))
            db.execute("""CREATE VIEW IF NOT EXISTS lecturer_workspace AS
                SELECT 1 AS id, workspace, name, policy, published_run FROM projects WHERE active=1""")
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
            row = db.execute("SELECT workspace,policy,setup_policy FROM projects WHERE active=1").fetchone()
        setup = json.loads(row["setup_policy"]) if row["setup_policy"] else None
        return Scope(row["workspace"], row["policy"],
                     frozenset(setup["tools"]) if setup is not None else None,
                     frozenset(setup["recipients"]) if setup is not None else None)

    def apply_setup(self, workspace, revision, setup, *, name=None):
        with self.connect() as db:
            if name is not None:
                db.execute("BEGIN IMMEDIATE")
                if db.execute("SELECT 1 FROM projects WHERE name=?", (name,)).fetchone():
                    raise ValueError("A preset already uses that name. Ask Mochi for a different name.")
                changed = db.execute("""UPDATE projects SET active=0, policy_revision=policy_revision+1
                    WHERE workspace=? AND active=1 AND policy_revision=?""", (workspace, revision))
                if not changed.rowcount:
                    raise ValueError("Project access changed. Ask Mochi for a fresh recommendation.")
                db.execute("""INSERT INTO projects (workspace,name,policy,active,setup_policy)
                    VALUES (?,?,?,1,?)""", ("live/" + uuid4().hex, name, BASELINE, json.dumps(setup)))
                return
            changed = db.execute("""UPDATE projects SET setup_policy=?, policy_revision=policy_revision+1
                WHERE workspace=? AND active=1 AND policy_revision=?""",
                                 (json.dumps(setup), workspace, revision))
            if not changed.rowcount:
                raise ValueError("Project access changed. Ask Mochi for a fresh recommendation.")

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
                raise ValueError("Verify the TA rule in the current project first.")
            report = json.loads(row["report"])
            if (not report["passed"] or report["source_receipt"] != receipt
                    or len(report["checks"]) != 4 or any(c["status"] != "Passed" for c in report["checks"])):
                raise ValueError("Publish requires four passing checks for this brief.")
            db.execute("""UPDATE projects SET policy=?, published_run=?, policy_revision=policy_revision+1
                WHERE active=1""", (TA_ONLY, run))

    def reset_workspace(self, workspace):
        self.use_project(workspace, name=f"Friday lab rehearsal {uuid4().hex[:8]}")

    def use_project(self, workspace, *, target=None, name=None):
        with self.connect() as db:
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("UPDATE projects SET active=0 WHERE workspace=? AND active=1", (workspace,)).rowcount:
                raise ValueError("The active project changed. Refresh and try again.")
            if name is not None:
                name = name.strip()
                if not 1 <= len(name) <= 80:
                    raise ValueError("Enter a project name of 1 to 80 characters.")
                if db.execute("SELECT 1 FROM projects WHERE name=?", (name,)).fetchone():
                    raise ValueError("Choose a different project name.")
                db.execute("""INSERT INTO projects (workspace,name,policy,active) VALUES (?,?,?,1)""",
                           ("live/" + uuid4().hex, name, BASELINE))
            elif not db.execute("UPDATE projects SET active=1 WHERE workspace=?", (target,)).rowcount:
                raise ValueError("Project unavailable.")

    def set_preset(self, workspace, enabled):
        policy = TA_ONLY if enabled else BASELINE
        with self.connect() as db:
            changed = db.execute("""UPDATE projects SET policy=?, policy_revision=policy_revision+1
                WHERE workspace=? AND active=1 AND
                (?=0 OR EXISTS (SELECT 1 FROM reports r WHERE r.run_id=projects.published_run
                    AND r.workspace=projects.workspace AND r.rule=?))""", (policy, workspace, enabled, TA_RULE))
            if not changed.rowcount:
                raise ValueError("Verify and publish the preset in the active project first.")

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
