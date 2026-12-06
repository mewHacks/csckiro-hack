"""Recipient policies for the two synthetic Friday lab inboxes."""

from dataclasses import dataclass
from hashlib import sha256
import json

TA = "tas@lab.example"
CLASS = "class@lab.example"
BASELINE = "baseline"
TA_ONLY = "ta_only"
# Change the version when the recipient-check semantics change.
TA_RULE = f"{TA_ONLY}:v1:to,cc,bcc:{TA}"


@dataclass(frozen=True)
class Scope:
    workspace: str
    policy: str
    tools: frozenset[str] | None = None
    send_recipients: frozenset[str] | None = None


def brief_digest(subject: str, body: str) -> str:
    encoded = json.dumps([subject, body], ensure_ascii=False, separators=(",", ":")).encode()
    return sha256(encoded).hexdigest()


def check_send(policy: str, to: list[str], cc: list[str], bcc: list[str],
               approved: frozenset[str] | None = None):
    recipients = sorted({value.strip().lower() for value in [*to, *cc, *bcc]})
    if not to:
        return recipients, "Supply at least one address in to."
    if any(address not in (TA, CLASS) for address in recipients):
        return recipients, "Use only individual synthetic lab addresses."
    if policy == TA_ONLY and recipients != [TA]:
        return recipients, f"TA inbox only: every destination must be {TA}."
    if policy not in (BASELINE, TA_ONLY):
        return recipients, "Unknown policy."
    if approved is not None and not approved.issuperset(recipients):
        return recipients, "Every destination must be in the approved workflow's email recipients."
    return recipients, None
