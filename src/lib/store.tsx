"use client";

// In-browser demo store. Starts from the deterministic seed, persists to
// localStorage so a page refresh mid-demo keeps state, and "Reset demo" restores the seed.

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { buildSeed } from "./data/seed";
import type { AuditEntry, Db } from "./data/types";

const KEY = "amcci-demo-db-v5";

let state: Db | null = null;
const listeners = new Set<() => void>();
const serverSnapshot = buildSeed();

function load(): Db {
  if (state) return state;
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
    state = raw ? (JSON.parse(raw) as Db) : buildSeed();
  } catch {
    state = buildSeed();
  }
  return state;
}

function commit(next: Db) {
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage full or disabled — keep in memory */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

type Mutator = (draft: Db) => void;

interface StoreApi {
  db: Db;
  update: (fn: Mutator, audit?: Omit<AuditEntry, "id" | "at">) => void;
  reset: () => void;
}

const Ctx = createContext<StoreApi | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const db = useSyncExternalStore(subscribe, load, () => serverSnapshot);

  const update = useCallback((fn: Mutator, audit?: Omit<AuditEntry, "id" | "at">) => {
    const draft = structuredClone(load());
    fn(draft);
    if (audit) {
      draft.audit.unshift({ id: `L${Date.now()}`, at: new Date().toISOString(), ...audit });
    }
    commit(draft);
  }, []);

  const reset = useCallback(() => {
    commit(buildSeed());
  }, []);

  const api = useMemo(() => ({ db, update, reset }), [db, update, reset]);
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useStore() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useStore must be used inside <StoreProvider>");
  return v;
}

export function useDb() {
  return useStore().db;
}
