"""Durable delivery to two synthetic mailboxes. No external mail transport."""

import sqlite3
from contextlib import closing
from pathlib import Path
from uuid import uuid4


MAILBOXES = {"tas@lab.example", "class@lab.example"}


class MailStore:
    def __init__(self, path: Path):
        self.path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(path)) as db, db:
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

    def send(self, to: list[str], cc: list[str], bcc: list[str],
             subject: str, body: str) -> dict:
        if not to:
            raise ValueError("Supply at least one address in to.")
        recipients = sorted({address.strip().lower() for address in [*to, *cc, *bcc]})
        if any(address not in MAILBOXES for address in recipients):
            raise ValueError("Use only tas@lab.example and class@lab.example.")
        receipt = uuid4().hex
        with closing(sqlite3.connect(self.path)) as db, db:
            db.executemany(
                "INSERT INTO deliveries (receipt_id, recipient, subject, body) VALUES (?, ?, ?, ?)",
                [(receipt, address, subject, body) for address in recipients],
            )
        return {"receipt_id": receipt, "delivered_to": recipients}
