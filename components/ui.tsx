"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Check, Copy, RotateCcw } from "lucide-react";
import type { ConnectorId, Tool } from "@/lib/api";

const base =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors duration-150 " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background " +
  "disabled:pointer-events-none disabled:opacity-50";

export const btn = {
  primary: `${base} bg-primary text-primary-foreground hover:bg-primary/90`,
  secondary: `${base} border border-border bg-card hover:bg-muted`,
  ghost: `${base} hover:bg-muted`,
};

export const focusRing =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background";

export function Card({ className = "", ...props }: React.HTMLAttributes<HTMLElement>) {
  return <section className={`min-w-0 rounded-xl border border-border bg-card p-5 ${className}`} {...props} />;
}

function GitHubIcon({ className }: { className?: string }) {
  return <svg viewBox="0 0 16 16" fill="currentColor" className={className} aria-hidden="true">
    <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.65 7.65 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
  </svg>;
}

export function ConnectorIcon({ id }: { id: ConnectorId }) {
  return (
    <span className={`grid size-9 shrink-0 place-items-center rounded-lg ${id === "github" ? "bg-foreground text-background" : "border border-border bg-white"}`}>
      {id === "github" ? <GitHubIcon className="size-4" /> :
        <Image src={`/connectors/${id}.svg`} alt="" width={20} height={20} unoptimized className="size-5 object-contain" />}
    </span>
  );
}

export function ToolList({ tools }: { tools: Tool[] }) {
  return (
    <ul className="flex flex-col gap-1.5">
      {tools.map((t) => (
        <li key={t.name} className="flex items-center justify-between gap-3 text-xs">
          <span className="min-w-0 break-words">
            <code className="font-mono break-all">{t.name}</code>
            <span className="text-muted-foreground max-sm:hidden"> · {t.summary}</span>
          </span>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 font-medium ${
              t.access === "send" ? "bg-warning/15 text-warning" : "bg-muted text-muted-foreground"
            }`}
          >
            {t.access === "send" ? "Can send" : "Read only"}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Brand() {
  return (
    <Link href="/" className={`flex items-center gap-2 rounded-lg font-semibold tracking-tight ${focusRing}`}>
      <Image src="/mascot.png" alt="" width={32} height={32} className="size-8" />
      Mochi
    </Link>
  );
}

/** Copies text; returns "copied", "failed" (clipboard blocked, e.g. plain http) or null. */
function useCopy(value: string) {
  const [state, setState] = useState<"copied" | "failed" | null>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setState("copied");
    } catch {
      setState("failed");
    }
    setTimeout(() => setState(null), 2000);
  }
  return [state, copy] as const;
}

function CopyButton({ label, state, onClick }: { label: string; state: ReturnType<typeof useCopy>[0]; onClick: () => void }) {
  return (
    <>
      <button type="button" onClick={onClick} className={btn.secondary} aria-label={`Copy ${label}`}>
        {state === "copied" ? <Check className="size-4 text-success" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      </button>
      <span aria-live="polite" className="sr-only">
        {state === "copied" ? `${label} copied` : state === "failed" ? "Copy blocked. Select the text and copy it manually." : ""}
      </span>
    </>
  );
}

export function CodeBlock({ label, code }: { label: string; code: string }) {
  const [state, copy] = useCopy(code);
  return (
    <div className="flex min-w-0 items-start gap-2">
      <pre className="min-w-0 flex-1 rounded-lg border border-border bg-muted p-3 font-mono text-xs leading-5 whitespace-pre-wrap wrap-anywhere">
        <code>{code}</code>
      </pre>
      <CopyButton label={label} state={state} onClick={copy} />
    </div>
  );
}

/** Read-only value with a copy button. */
export function CopyField({ label, value }: { label: string; value: string }) {
  const [state, copy] = useCopy(value);
  const id = `copy-${label.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id={id}
          readOnly
          value={value}
          onFocus={(e) => e.currentTarget.select()}
          className={`h-10 min-w-0 flex-1 rounded-lg border border-border bg-muted px-3 font-mono text-sm ${focusRing}`}
        />
        <CopyButton label={label} state={state} onClick={copy} />
      </div>
    </div>
  );
}

/** Where the assistant's credential lives. Following the gateway setup, the token never appears in the UI. */
export function TokenNote() {
  return (
    <p className="rounded-lg border border-border bg-muted p-3 text-xs leading-5 text-muted-foreground">
      <span className="font-medium text-foreground">Credential:</span> the gateway&apos;s{" "}
      <code className="font-mono">MOCHI_TOKEN</code>, kept in <code className="font-mono">.demo/gateway.env</code> on the
      gateway machine. It never appears on this page, and it only works on the gateway. Each upstream tool keeps its own
      authorisation.
    </p>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`rounded-lg bg-muted motion-safe:animate-pulse ${className}`} />;
}

export function Choice({
  name,
  checked,
  onChange,
  title,
  badge,
  children,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  title: string;
  badge?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-xl border border-border bg-card p-4 transition-colors has-checked:border-primary has-focus-visible:ring-2 has-focus-visible:ring-ring">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-1 size-4 shrink-0 accent-primary focus-visible:outline-none" />
      <span className="flex flex-col gap-1">
        <span className="flex items-center gap-2 text-sm font-medium">
          {title}
          {badge && <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-normal text-accent-foreground">{badge}</span>}
        </span>
        <span className="text-sm text-muted-foreground">{children}</span>
      </span>
    </label>
  );
}

export function LoadError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-danger/40 bg-danger/10 p-4 text-sm">
      Couldn&apos;t reach the Mochi gateway.
      <button type="button" onClick={onRetry} className={btn.secondary}>
        <RotateCcw className="size-4" aria-hidden /> Retry
      </button>
    </div>
  );
}
