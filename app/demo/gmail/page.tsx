"use client";

import { useCallback, useEffect, useState } from "react";
import { Inbox, Mail, RefreshCw, ArrowLeft } from "lucide-react";
import { LecturerAccess } from "@/components/lecturer-access";
import { WORKSPACE } from "@/lib/api";
import { request } from "@/lib/workspace";

type InboxData = {
  project: string;
  recipient: string;
  phase: "live" | "baseline" | "ta_only";
  messages: { receipt_id: string; subject: string; body: string; delivered_at: string }[];
};
const titles = {
  live: "Live inbox",
  baseline: "Verification · Before the rule",
  ta_only: "Verification · After the rule",
};

export default function DemoGmail() {
  const [data, setData] = useState<InboxData | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState("");
  const refresh = useCallback(() => {
    const search = window.location.search;
    return request<InboxData>("/api/inbox" + search)
      .then((inbox) => {
        setData(inbox);
        setQuery(search);
        setError("");
      })
      .catch((err: Error) => {
        setData(null);
        setError(err.message);
      });
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  if (error === "Sign in required") return <LecturerAccess onLogin={refresh} />;
  const msg = data?.messages.find((m) => m.receipt_id === open);
  function mailbox(address: string) {
    const q = new URLSearchParams(query);
    q.set("recipient", address);
    return "?" + q.toString();
  }
  return (
    <div className="min-h-screen bg-[#edf2fa] text-[#233044]">
      <header className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 md:px-9">
        <h1 className="flex items-center gap-3 text-2xl font-medium">
          <Mail className="text-[#b54839]" aria-hidden />
          Demo Gmail
        </h1>
        <a href="/dashboard/" className="rounded-full border border-[#a5b5cc] px-4 py-2 text-sm">
          Back to Mochi
        </a>
      </header>
      <main className="grid items-start gap-4 p-4 md:grid-cols-[15rem_minmax(0,1fr)] md:px-8">
        <nav aria-label="Demo mailboxes" className="grid gap-2">
          {WORKSPACE.inboxes.map((i) => (
            <a
              key={i.id}
              href={mailbox(i.address)}
              aria-current={data?.recipient === i.address ? "page" : undefined}
              className="flex items-center gap-3 rounded-full px-4 py-3 text-sm aria-[current=page]:bg-[#cfdef7] aria-[current=page]:font-semibold"
            >
              <Inbox size={17} />
              {i.label}
            </a>
          ))}
        </nav>
        <section className="min-h-80 min-w-0 rounded-2xl bg-white p-5 md:p-7">
          {error ? (
            <p role="alert">
              {error}{" "}
              <button className="underline" onClick={refresh}>
                Retry
              </button>
            </p>
          ) : !data ? (
            <p>Opening inbox…</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#dae0e9] pb-4">
                <div>
                  <p className="text-xs font-semibold text-[#55667f]">{data.project} · {titles[data.phase]}</p>
                  <h2 className="break-all text-xl font-medium">{data.recipient}</h2>
                </div>
                <button
                  className="inline-flex items-center gap-2 rounded-full bg-[#eff3f9] px-3 py-2 text-sm"
                  onClick={refresh}
                >
                  <RefreshCw size={16} />
                  Refresh
                </button>
              </div>
              {msg ? (
                <article className="mt-5">
                  <button onClick={() => setOpen("")} className="mb-6 inline-flex items-center gap-2 text-sm">
                    <ArrowLeft size={16} />
                    Inbox
                  </button>
                  <h3 className="text-xl font-medium">{msg.subject}</h3>
                  <p className="my-3 text-sm">
                    To {data.recipient} · {msg.delivered_at} UTC
                  </p>
                  <p className="whitespace-pre-wrap break-words text-sm leading-6">{msg.body}</p>
                  <p className="mt-8 break-all text-xs text-[#55667f]">Receipt {msg.receipt_id}</p>
                </article>
              ) : data.messages.length ? (
                <ul>
                  {data.messages.map((m) => (
                    <li key={m.receipt_id} className="border-b border-[#e0e5eb]">
                      <button
                        className="grid w-full gap-1 py-4 text-left hover:bg-[#f7f9fd]"
                        onClick={() => setOpen(m.receipt_id)}
                      >
                        <strong>{m.subject}</strong>
                        <span className="truncate text-sm">{m.body}</span>
                        <time className="text-xs text-[#55667f]">{m.delivered_at} UTC</time>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="py-16 text-center">
                  <Inbox className="mx-auto mb-3 text-[#62758c]" />
                  <h3 className="font-medium">Inbox empty</h3>
                  <p className="text-sm">0 deliveries to this mailbox.</p>
                </div>
              )}
            </>
          )}
        </section>
      </main>
    </div>
  );
}
