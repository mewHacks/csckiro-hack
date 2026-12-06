"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { Audience, ConnectorId } from "./api";

// What the user told the companion. Lives in localStorage.
// ponytail: per-browser storage, move to the gateway once it has accounts.
export type Setup = {
  onboarded: boolean;
  workflow: string;
  connectors: ConnectorId[];
  audience: Audience;
  published: { audience: Audience; at: string } | null;
};

export const DEFAULT_SETUP: Setup = {
  onboarded: false,
  workflow: "",
  connectors: ["github", "drive", "gmail"],
  audience: "anyone",
  published: null,
};

const KEY = "toolprint.setup";
const listeners = new Set<() => void>();

function subscribe(fn: () => void) {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
}

function parse(raw: string | null): Setup {
  try {
    return { ...DEFAULT_SETUP, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    return DEFAULT_SETUP;
  }
}

export function saveSetup(patch: Partial<Setup>) {
  const next = { ...parse(localStorage.getItem(KEY)), ...patch };
  localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((fn) => fn());
}

/** null while server-rendering, then the stored setup (or defaults). */
export function useSetup(): Setup | null {
  const raw = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(KEY) ?? "",
    () => null,
  );
  return useMemo(() => (raw === null ? null : parse(raw)), [raw]);
}

type Load<T> = { status: "loading" } | { status: "error"; error: Error } | { status: "ready"; data: T };

/** Runs a mock/gateway read once, with retry. Pass a stable (module-level) function. */
export function useLoad<T>(fn: () => Promise<T>): Load<T> & { retry: () => void } {
  const [state, setState] = useState<Load<T>>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    fn().then(
      (data) => live && setState({ status: "ready", data }),
      (error) => live && setState({ status: "error", error }),
    );
    return () => {
      live = false;
    };
  }, [fn, attempt]);
  return {
    ...state,
    retry: () => {
      setState({ status: "loading" });
      setAttempt((n) => n + 1);
    },
  };
}
