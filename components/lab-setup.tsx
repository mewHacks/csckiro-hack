"use client";

import { useState } from "react";
import { CodeBlock, CopyField, TokenNote } from "@/components/ui";

type Client = "desktop" | "codex";
const prompt =
  "Use the active Mochi project. Check whether Friday’s AWS lab is ready. Compare the latest GitHub changes and CI results with the Drive handout and the TA email thread. Send the TAs a readiness brief with anything they need to fix before class.";

export function LabSetup({
  endpoint,
  hasBrief,
  refresh,
}: {
  endpoint: string;
  hasBrief: boolean;
  refresh: () => void;
}) {
  const [client, setClient] = useState<Client>("desktop");
  const [workflow, setWorkflow] = useState(prompt);
  return (
    <details open={!hasBrief} className="min-w-0 rounded-xl border border-border bg-card p-5">
      <summary className="cursor-pointer text-lg font-semibold">Set up the Friday lab</summary>
      <div className="mt-4 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4">
        <details className="min-w-0 rounded-lg bg-muted p-3">
          <summary className="cursor-pointer font-medium">Connect your assistant</summary>
          <div className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-3">
            <CopyField label="MCP server URL" value={endpoint} />
            <TokenNote />
            <label>
              Assistant{" "}
              <select
                className="rounded border border-border bg-card p-1"
                value={client}
                onChange={(e) => setClient(e.target.value as Client)}
              >
                <option value="desktop">Claude Desktop</option>
                <option value="codex">Codex</option>
              </select>
            </label>
            <ClientSteps client={client} url={endpoint} />
            <p className="text-sm">
              Use the Mochi connector for this lab. Its rules apply to calls through this gateway.
            </p>
          </div>
        </details>
        <div>
          <h3 className="font-medium">Ask your assistant to check lab readiness</h3>
          <p className="mb-2 text-sm text-muted-foreground">
            Copy the prompt into your assistant and approve the send to the TA inbox.
          </p>
          <details className="mb-2 text-sm">
            <summary className="cursor-pointer">Edit the workflow prompt</summary>
            <label htmlFor="workflow" className="mt-2 block">
              Your lab workflow
            </label>
            <textarea
              id="workflow"
              value={workflow}
              onChange={(e) => setWorkflow(e.target.value)}
              rows={4}
              className="mt-1 w-full rounded-lg border border-border bg-card p-2"
            />
          </details>
          <CodeBlock label="Friday lab prompt" code={workflow} />
        </div>
        <button
          type="button"
          className="w-fit rounded-lg border border-border px-3 py-2 text-sm"
          onClick={refresh}
        >
          Refresh delivered briefs
        </button>
      </div>
    </details>
  );
}

function ClientSteps({ client, url }: { client: Client; url: string }) {
  if (client === "desktop")
    return (
      <div className="flex flex-col gap-2 text-sm">
        <p>
          Install the bridge with{" "}
          <code className="font-mono">uv sync --frozen --group desktop --python 3.11</code>. Add this under{" "}
          <code className="font-mono">mcpServers</code> in{" "}
          <code className="font-mono break-all">
            ~/Library/Application Support/Claude/claude_desktop_config.json
          </code>
          , using your project path, then relaunch Claude Desktop.
        </p>
        <CodeBlock
          label="Claude Desktop config"
          code={`"mochi": {\n  "command": "/absolute/project/path/.venv/bin/python",\n  "args": ["/absolute/project/path/scripts/mochi_desktop_bridge.py"],\n  "env": {"MOCHI_MCP_URL": "${url}"}\n}`}
        />
      </div>
    );
  return (
    <div className="flex flex-col gap-2 text-sm">
      <p>
        With <code className="font-mono">MOCHI_TOKEN</code> exported, start Codex:
      </p>
      <CodeBlock
        label="Codex command"
        code={`codex -c 'mcp_servers.mochi.url="${url}"' \\\n  -c 'mcp_servers.mochi.bearer_token_env_var="MOCHI_TOKEN"'`}
      />
    </div>
  );
}
