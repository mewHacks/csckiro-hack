"use client";

import { useState } from "react";
import { Brand, btn, Card } from "./ui";
import { request } from "@/lib/workspace";

export function LecturerAccess({ onLogin }: { onLogin: () => void }) {
  const [error, setError] = useState("");
  return (
    <main className="mx-auto grid w-full max-w-md gap-6 px-4 py-16">
      <Brand />
      <Card>
        <h1 className="mb-2 text-2xl font-semibold">Open your lab workspace</h1>
        <p className="mb-5 text-sm text-muted-foreground">
          Sign in to review the Friday lab and its demo inboxes.
        </p>
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            const key = String(new FormData(e.currentTarget).get("key") ?? "");
            try {
              await request("/dashboard/login", { key });
              onLogin();
            } catch (err) {
              setError((err as Error).message);
            }
          }}
        >
          <label htmlFor="key">Lecturer key</label>
          <input
            id="key"
            name="key"
            type="password"
            required
            autoComplete="current-password"
            className="rounded-lg border border-border p-2"
          />
          {error && <p role="alert">{error}</p>}
          <button className={btn.primary}>Open workspace</button>
        </form>
      </Card>
    </main>
  );
}
