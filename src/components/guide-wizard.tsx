"use client";

// In-app test guide. A floating "Test guide" button (bottom left) opens step-by-step tracks for
// setting up and testing the demo. Steps tick themselves when the app sees them done; the rest
// are ticked by hand. Hide it for a client demo; bring it back with ?guide=1 on the link.

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Copy, EyeOff, ListChecks, Maximize2, Minimize2, RotateCcw, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/format";
import { useStore } from "@/lib/store";
import { ALL_STEPS, TRACKS, type CheckCtx, type ServerStatus, type Step } from "@/lib/guide/scenarios";
import { record, resetGuide, setGuide, useGuide, type GuideState } from "@/lib/guide/signals";

/** Mounted once in the root layout (so /verify counts too): records pages, phone width and ?guide=. */
export function GuideTracker() {
  return (
    <Suspense fallback={null}>
      <Tracker />
    </Suspense>
  );
}

function Tracker() {
  const path = usePathname();
  const params = useSearchParams();
  const flag = params.get("guide");

  useEffect(() => {
    record({ type: "path", path });
  }, [path]);

  useEffect(() => {
    if (flag === "1") setGuide((s) => ({ ...s, hidden: false, open: true, mini: false }));
    if (flag === "0") setGuide((s) => ({ ...s, hidden: true, open: false }));
  }, [flag]);

  useEffect(() => {
    const f = () => {
      if (window.innerWidth < 640) record({ type: "narrow" });
    };
    f();
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  }, []);

  return null;
}

const required = ALL_STEPS.filter((s) => !s.optional);

function ctxFor(db: CheckCtx["db"], g: GuideState, status: ServerStatus | null): CheckCtx {
  return { db, g, status, host: window.location.hostname, hasCode: !!window.localStorage.getItem("munshi-code") };
}

export function GuideWizard() {
  const g = useGuide();
  const { db } = useStore();
  const [status, setStatus] = useState<ServerStatus | null>(null);

  // ask the server once per opening whether live AI is configured (no tokens spent)
  useEffect(() => {
    if (!g.open) return;
    let live = true;
    fetch("/api/munshi/status", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<ServerStatus>) : null))
      .then((s) => live && s && setStatus(s))
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [g.open]);

  // tick every step whose check now passes (ticks stay until "Restart guide")
  useEffect(() => {
    const ctx = ctxFor(db, g, status);
    const newly = ALL_STEPS.filter((s) => !g.done[s.id] && s.check?.(ctx)).map((s) => s.id);
    if (newly.length) setGuide((s) => ({ ...s, done: { ...s.done, ...Object.fromEntries(newly.map((id) => [id, true as const])) } }));
  }, [db, g, status]);

  if (g.hidden) return null;
  const doneCount = required.filter((s) => g.done[s.id]).length;

  return (
    <div className="print:hidden">
      {!g.open && (
        <button
          onClick={() => setGuide((s) => ({ ...s, open: true, mini: false }))}
          className="fixed bottom-4 left-4 z-30 flex items-center gap-2 rounded-full bg-ink px-3.5 py-2 text-xs font-medium text-white shadow-lg ring-1 ring-white/20 hover:brightness-110"
          aria-label="Open the test guide"
        >
          <ListChecks size={15} />
          Test guide
          <span className="rounded-full bg-white/15 px-1.5 tabular-nums">
            {doneCount}/{required.length}
          </span>
        </button>
      )}
      {g.open && (g.mini ? <Mini g={g} /> : <Panel g={g} status={status} doneCount={doneCount} />)}
    </div>
  );
}

function Panel({ g, status, doneCount }: { g: GuideState; status: ServerStatus | null; doneCount: number }) {
  const track = TRACKS.find((t) => t.id === g.track);
  const idx = track ? TRACKS.indexOf(track) : -1;
  const close = () => setGuide((s) => ({ ...s, open: false }));
  const pct = Math.round((doneCount / required.length) * 100);

  return (
    <section
      aria-label="Test guide"
      className="fixed inset-x-2 bottom-2 z-40 flex max-h-[80vh] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-2xl sm:inset-x-auto sm:bottom-4 sm:left-4 sm:w-[400px]"
    >
      <header className="border-b border-line px-4 pb-3 pt-3">
        <div className="flex items-center gap-2">
          {track ? (
            <button onClick={() => setGuide((s) => ({ ...s, track: undefined }))} className="-ml-1 rounded p-1 text-muted hover:bg-canvas hover:text-ink" aria-label="All tracks">
              <ChevronLeft size={16} />
            </button>
          ) : (
            <ListChecks size={16} className="text-brand" />
          )}
          <h2 className="flex-1 truncate text-sm font-semibold text-ink">{track ? track.title : "Test guide"}</h2>
          <button onClick={() => setGuide((s) => ({ ...s, mini: true }))} className="rounded p-1 text-muted hover:bg-canvas hover:text-ink" title="Shrink to the current step" aria-label="Shrink the guide">
            <Minimize2 size={14} />
          </button>
          <button
            onClick={() => {
              if (confirm("Hide the test guide? Add ?guide=1 to the link to bring it back.")) setGuide((s) => ({ ...s, hidden: true, open: false }));
            }}
            className="rounded p-1 text-muted hover:bg-canvas hover:text-ink"
            title="Hide for a client demo (?guide=1 brings it back)"
            aria-label="Hide the guide"
          >
            <EyeOff size={15} />
          </button>
          <button onClick={close} className="rounded p-1 text-muted hover:bg-canvas hover:text-ink" aria-label="Close the guide">
            <X size={16} />
          </button>
        </div>
        <div className="mt-2.5 flex items-center gap-2">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-canvas">
            <div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="text-[11px] tabular-nums text-muted">
            {doneCount} of {required.length} steps
          </span>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {track ? <TrackView steps={track.steps} g={g} status={status} /> : <TrackList g={g} />}
      </div>

      <footer className="flex items-center gap-2 border-t border-line px-3 py-2">
        {track ? (
          <>
            <button
              disabled={idx <= 0}
              onClick={() => setGuide((s) => ({ ...s, track: TRACKS[idx - 1]?.id }))}
              className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted hover:bg-canvas hover:text-ink disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Back
            </button>
            <span className="flex-1" />
            {idx < TRACKS.length - 1 ? (
              <button
                onClick={() => setGuide((s) => ({ ...s, track: TRACKS[idx + 1].id }))}
                className="flex items-center gap-1 rounded-md bg-brand px-2.5 py-1.5 text-xs font-medium text-white hover:brightness-95"
              >
                Next: {TRACKS[idx + 1].title.split(" · ")[0]} <ChevronRight size={14} />
              </button>
            ) : (
              <button onClick={() => setGuide((s) => ({ ...s, track: undefined }))} className="rounded-md bg-brand px-2.5 py-1.5 text-xs font-medium text-white hover:brightness-95">
                All tracks
              </button>
            )}
          </>
        ) : (
          <>
            <button
              onClick={() => {
                if (confirm("Clear all ticks and start the guide again? The demo data is not changed.")) resetGuide();
              }}
              className="flex items-center gap-1 rounded-md px-2 py-1.5 text-xs text-muted hover:bg-canvas hover:text-ink"
            >
              <RotateCcw size={13} /> Restart guide
            </button>
            <span className="flex-1 text-right text-[11px] text-muted">Ticks save in this browser</span>
          </>
        )}
      </footer>
    </section>
  );
}

function TrackList({ g }: { g: GuideState }) {
  return (
    <div className="p-2">
      <p className="px-2 pb-2 pt-1 text-xs leading-relaxed text-muted">
        Follow the tracks in order. Most steps tick themselves when the app sees them done; tick the others by hand. Press <b>Reset demo</b> before each run.
      </p>
      <ul className="space-y-1">
        {TRACKS.map((t) => {
          const req = t.steps.filter((s) => !s.optional);
          const n = req.filter((s) => g.done[s.id]).length;
          const complete = n === req.length;
          return (
            <li key={t.id}>
              <button onClick={() => setGuide((s) => ({ ...s, track: t.id }))} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-canvas">
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold",
                    complete ? "bg-brand text-white" : n ? "bg-brand-soft text-brand-strong" : "bg-canvas text-muted ring-1 ring-inset ring-line",
                  )}
                >
                  {complete ? <Check size={14} /> : `${n}/${req.length}`}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-medium text-ink">{t.title}</span>
                  <span className="block truncate text-[11px] text-muted">{t.blurb}</span>
                </span>
                <ChevronRight size={15} className="text-muted" />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function TrackView({ steps, g, status }: { steps: Step[]; g: GuideState; status: ServerStatus | null }) {
  const nextId = steps.find((s) => !g.done[s.id] && !s.optional)?.id;
  return (
    <ol className="space-y-1 p-2">
      {steps.map((s, i) => (
        <StepRow key={s.id} step={s} n={i + 1} done={!!g.done[s.id]} current={s.id === nextId} status={status} />
      ))}
    </ol>
  );
}

function StepRow({ step: s, n, done, current, status }: { step: Step; n: number; done: boolean; current: boolean; status: ServerStatus | null }) {
  const { reset } = useStore();
  const path = usePathname();
  const [copied, setCopied] = useState(false);
  const toggle = () =>
    setGuide((g) => {
      const d = { ...g.done };
      if (d[s.id]) delete d[s.id];
      else d[s.id] = true;
      return { ...g, done: d };
    });
  // after an action, shrink to the current step so the page underneath is usable
  const shrink = () => setGuide((g) => ({ ...g, mini: true }));

  return (
    <li className={cn("rounded-lg px-2 py-2.5", current && "bg-brand-soft/40 ring-1 ring-inset ring-brand/25")}>
      <div className="flex gap-3">
        <button
          onClick={toggle}
          disabled={!!s.check && !done}
          title={s.check ? (done ? "Checked by the app" : "Ticks itself when the app sees it done") : done ? "Untick" : "Tick when done"}
          aria-label={done ? `Step ${n} done` : `Step ${n} not done`}
          className={cn(
            "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition",
            done ? "bg-brand text-white" : "bg-surface text-muted ring-1 ring-inset ring-line",
            !s.check && !done && "hover:ring-brand hover:text-brand",
          )}
        >
          {done ? <Check size={13} /> : n}
        </button>
        <div className="min-w-0 flex-1">
          <p className={cn("text-[13px] font-medium leading-snug", done ? "text-muted" : "text-ink")}>
            {s.title}
            {s.optional && <span className="ml-1.5 rounded bg-canvas px-1 py-px text-[10px] font-normal text-muted">optional</span>}
          </p>
          {s.detail && <p className="mt-1 text-xs leading-relaxed text-muted" dir="auto">{s.detail}</p>}
          {s.id === "setup-key" && status && (
            <p className={cn("mt-1 text-[11px]", status.apiKey ? "text-brand-strong" : "text-amber-700")}>
              Server: {status.apiKey ? "API key found." : "no API key in the environment yet."}
            </p>
          )}
          {s.id === "setup-code" && status && (
            <p className="mt-1 text-[11px] text-muted">Server: {status.accessCodeRequired ? "access code is on." : "access code is off (anyone with the link can use live AI)."}</p>
          )}
          {s.code && (
            <div className="mt-1.5 flex items-center gap-1 rounded-md bg-canvas px-2 py-1 ring-1 ring-inset ring-line">
              <code className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink">{s.code}</code>
              <button
                onClick={() => {
                  void navigator.clipboard?.writeText(s.code ?? "").then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  });
                }}
                className="rounded p-0.5 text-muted hover:text-ink"
                aria-label="Copy"
              >
                {copied ? <Check size={12} /> : <Copy size={12} />}
              </button>
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {s.href && path !== s.href && (
              <Link href={s.href} onClick={shrink} className="rounded-md bg-surface px-2 py-1 text-[11px] font-medium text-ink ring-1 ring-inset ring-line hover:ring-brand/50">
                Go there →
              </Link>
            )}
            {s.ask && (
              <button
                onClick={() => {
                  shrink();
                  window.dispatchEvent(new CustomEvent("munshi:ask", { detail: s.ask }));
                }}
                className="flex items-center gap-1 rounded-md bg-ai px-2 py-1 text-[11px] font-medium text-white hover:brightness-95"
              >
                <Sparkles size={11} /> Ask: <span dir="auto" className="max-w-[190px] truncate">{s.ask}</span>
              </button>
            )}
            {s.action === "reset" && (
              <button
                onClick={() => {
                  if (confirm("Reset the demo to its starting data?")) {
                    reset();
                    shrink();
                  }
                }}
                className="flex items-center gap-1 rounded-md bg-surface px-2 py-1 text-[11px] font-medium text-ink ring-1 ring-inset ring-line hover:ring-brand/50"
              >
                <RotateCcw size={11} /> Reset demo now
              </button>
            )}
            {!s.check && !done && (
              <button onClick={toggle} className="rounded-md px-2 py-1 text-[11px] font-medium text-brand hover:bg-brand-soft">
                Mark done
              </button>
            )}
            {s.check && !done && <span className="text-[10px] text-muted">Ticks itself</span>}
          </div>
        </div>
      </div>
    </li>
  );
}

/** Shrunk guide: just the current step, so the tester can work the page underneath. */
function Mini({ g }: { g: GuideState }) {
  const track = TRACKS.find((t) => t.id === g.track);
  const step = track?.steps.find((s) => !g.done[s.id] && !s.optional);
  const idx = track ? TRACKS.indexOf(track) : -1;
  const expand = () => setGuide((s) => ({ ...s, mini: false }));
  const path = usePathname();
  const n = track && step ? track.steps.indexOf(step) + 1 : 0;

  return (
    <section aria-label="Test guide (current step)" className="fixed bottom-4 left-4 z-40 w-[min(340px,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-3 shadow-2xl lg:w-[212px]">
      <div className="flex items-center gap-1.5">
        <ListChecks size={13} className="shrink-0 text-brand" />
        <p className="min-w-0 flex-1 truncate text-[10px] font-semibold uppercase tracking-wide text-muted">{track ? track.title : "Test guide"}</p>
        <button onClick={expand} className="rounded p-0.5 text-muted hover:text-ink" aria-label="Expand the guide">
          <Maximize2 size={13} />
        </button>
        <button onClick={() => setGuide((s) => ({ ...s, open: false }))} className="rounded p-0.5 text-muted hover:text-ink" aria-label="Close the guide">
          <X size={14} />
        </button>
      </div>
      {!track ? (
        <button onClick={expand} className="mt-2 text-xs font-medium text-brand">Pick a track →</button>
      ) : !step ? (
        <div className="mt-2">
          <p className="flex items-center gap-1.5 text-[13px] font-medium text-ink">
            <Check size={14} className="text-brand" /> Track done
          </p>
          {idx < TRACKS.length - 1 && (
            <button onClick={() => setGuide((s) => ({ ...s, track: TRACKS[idx + 1].id }))} className="mt-1.5 text-xs font-medium text-brand">
              Next: {TRACKS[idx + 1].title.split(" · ")[0]} →
            </button>
          )}
        </div>
      ) : (
        <div className="mt-2">
          <p className="text-[13px] font-medium leading-snug text-ink">
            <span className="mr-1 text-muted">{n}.</span>
            {step.title}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {step.href && path !== step.href && (
              <Link href={step.href} className="rounded-md bg-surface px-2 py-1 text-[11px] font-medium text-ink ring-1 ring-inset ring-line hover:ring-brand/50">
                Go there →
              </Link>
            )}
            {step.ask && (
              <button
                onClick={() => window.dispatchEvent(new CustomEvent("munshi:ask", { detail: step.ask }))}
                className="flex items-center gap-1 rounded-md bg-ai px-2 py-1 text-[11px] font-medium text-white hover:brightness-95"
              >
                <Sparkles size={11} /> Ask AI Munshi
              </button>
            )}
            {step.check ? (
              <span className="text-[10px] text-muted">Ticks itself</span>
            ) : (
              <button
                onClick={() => setGuide((s) => ({ ...s, done: { ...s.done, [step.id]: true } }))}
                className="rounded-md px-2 py-1 text-[11px] font-medium text-brand hover:bg-brand-soft"
              >
                Mark done
              </button>
            )}
            <button onClick={expand} className="text-[11px] text-muted underline-offset-2 hover:underline">
              Details
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
