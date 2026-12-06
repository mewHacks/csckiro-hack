"""Read-only snapshots of the three sources in the synthetic Friday lab."""

import json
from pathlib import Path

from mcp.server.fastmcp import FastMCP
from mcp.types import ToolAnnotations


def register_lab_reads(server: FastMCP) -> None:
    fixture = Path(__file__).resolve().parents[1] / "fixtures" / "friday-lab.json"
    lab = json.loads(fixture.read_text(encoding="utf-8"))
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
