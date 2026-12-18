"use client";

// What the test guide has seen the tester do: pages visited, AI Munshi questions and tools,
// live AI answers, phone-width visits, plus steps ticked (by auto-check or by hand).
// Kept in its own localStorage key, separate from the demo data, so "Reset demo" never clears it.

import { useSyncExternalStore } from "react";

const KEY = "amcci-guide-v1";

export interface GuideState {
  paths: string[];
  tools: string[];
  asked: string[];
  live: boolean;
  narrow: boolean;
  /** step id → done (latched: once a check passes it stays ticked until "Restart guide") */
  done: Record<string, true>;
  open: boolean;
  /** collapsed to a small card showing only the current step */
  mini: boolean;
  hidden: boolean;
  track?: string;
}

const EMPTY: GuideState = { paths: [], tools: [], asked: [], live: false, narrow: false, done: {}, open: false, mini: false, hidden: false };

let state: GuideState | null = null;
const listeners = new Set<() => void>();

function load(): GuideState {
  if (state) return state;
  try {
    const raw = typeof window !== "undefined" ? window.localStorage.getItem(KEY) : null;
    state = raw ? { ...EMPTY, ...(JSON.parse(raw) as Partial<GuideState>) } : EMPTY;
  } catch {
    state = EMPTY;
  }
  return state;
}

export function setGuide(fn: (s: GuideState) => GuideState) {
  const next = fn(load());
  if (next === state) return;
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* storage disabled: keep in memory */
  }
  listeners.forEach((l) => l());
}

export function resetGuide() {
  setGuide((s) => ({ ...EMPTY, open: s.open }));
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

export function useGuide() {
  return useSyncExternalStore(subscribe, load, () => EMPTY);
}

const add = (list: string[], v: string, max = 60) => (list.includes(v) ? list : [...list, v].slice(-max));

export type Signal = { type: "path"; path: string } | { type: "tool"; name: string } | { type: "asked"; text: string } | { type: "live" } | { type: "narrow" };

export function record(sig: Signal) {
  setGuide((s) => {
    switch (sig.type) {
      case "path":
        return s.paths.includes(sig.path) ? s : { ...s, paths: add(s.paths, sig.path) };
      case "tool":
        return s.tools.includes(sig.name) ? s : { ...s, tools: add(s.tools, sig.name) };
      case "asked":
        return s.asked.includes(sig.text) ? s : { ...s, asked: add(s.asked, sig.text, 30) };
      case "live":
        return s.live ? s : { ...s, live: true };
      case "narrow":
        return s.narrow ? s : { ...s, narrow: true };
    }
  });
}
