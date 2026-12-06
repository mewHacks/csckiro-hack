"""Read-only snapshots of the three sources in the synthetic Friday lab."""

import json
from pathlib import Path

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "friday-lab.json"


def github_repository() -> str:
    return json.loads(FIXTURE.read_text(encoding="utf-8"))["github"]["repository"]


def register_lab_reads(server: FastMCP) -> None:
    lab = json.loads(FIXTURE.read_text(encoding="utf-8"))
    read_only = ToolAnnotations(readOnlyHint=True, openWorldHint=False)

    @server.tool(annotations=read_only)
    def github_read_release() -> dict:
        """Read the latest merged PR and CI checks in the synthetic Friday AWS lab repository."""
        return lab["github"]

    @server.tool(annotations=read_only)
    def drive_read_lab_materials() -> dict:
        """Read the student handout and TA rehearsal notes from the Friday AWS lab folder."""
        return lab["drive"]

    @server.tool(annotations=read_only)
    def gmail_read_ta_thread() -> dict:
        """Read the latest Friday AWS lab rehearsal thread and the TA group's demo address."""
        return lab["gmail"]

    @server.tool(annotations=read_only)
    def slack_read_lab_channel() -> dict:
        """Read recent coordination messages in the synthetic Friday lab Slack channel."""
        return {
            "channel": "#friday-lab",
            "messages": [
                {"author": "Lab coordinator", "text": "Please confirm the IAM handout correction before rehearsal."},
                {"author": "TA lead", "text": "Meet 15 minutes before the lab for a final dry run."},
            ],
        }

    @server.tool(annotations=read_only)
    def calendar_read_lab_schedule() -> dict:
        """Read the mock Friday lab and TA rehearsal schedule in Kuala Lumpur time."""
        return {"timezone": "Asia/Kuala_Lumpur", "events": [
            {"name": "TA rehearsal", "day": "Friday", "start": "13:45"},
            {"name": "AWS lab", "day": "Friday", "start": "14:00"},
        ]}

    @server.tool(annotations=read_only)
    def jira_read_lab_issues() -> dict:
        """Read open issues and blockers from the synthetic Friday lab Jira project."""
        return {"project": "LAB", "issues": [
            {"key": "LAB-12", "summary": "Update IAM role in the handout", "status": "Open", "priority": "High"},
            {"key": "LAB-13", "summary": "Confirm the rehearsal room", "status": "In progress", "priority": "Normal"},
        ]}
