"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type Anthropic from "@anthropic-ai/sdk";
import { ArrowUp, CheckCircle2, Loader2, RotateCcw, ShieldCheck, Sparkles, WifiOff, X } from "lucide-react";
import { cn, rs } from "@/lib/format";
import { useStore } from "@/lib/store";
import { runTool, reminderText, type Card, type Proposal } from "@/lib/munshi/tools";
import { offlineAnswer } from "@/lib/munshi/offline";

/** The demo link may carry ?code=… (MUNSHI_ACCESS_CODE on the server); remember it for this browser. */
function accessCode() {
  const fromUrl = new URLSearchParams(window.location.search).get("code");
  if (fromUrl) localStorage.setItem("munshi-code", fromUrl);
  return fromUrl ?? localStorage.getItem("munshi-code") ?? "";
}
import { issueService, recordPayment, sendReminders } from "@/lib/data/actions";
import { memberById } from "@/lib/data/queries";
import type { Db } from "@/lib/data/types";
import { CURRENT_USER } from "@/lib/data/config";
import { record } from "@/lib/guide/signals";

const SUGGESTED = [
  "What needs my attention today?",
  "How much did visa letters earn this month?",
  "Send renewal reminders in Urdu to textile members",
  "کتنے ممبران نادہندہ ہیں؟",
];

type Item =
  | { id: string; kind: "user"; text: string }
  | { id: string; kind: "assistant"; text: string; offline?: boolean }
  | { id: string; kind: "card"; card: Card }
  | { id: string; kind: "step"; text: string }
  | { id: string; kind: "done"; text: string; href?: string };

const STEP_LABEL: Record<string, string> = {
  get_today_briefing: "Reading today's approvals, renewals and collections",
  search_members: "Searching the member register",
  get_member_profile: "Opening the member record",
  list_defaulters: "Listing defaulters from the ledger",
  list_pending_renewals: "Listing unpaid renewal invoices",
  get_collections: "Adding up posted receipts",
  get_service_stats: "Counting service requests",
  list_pending_approvals: "Reading the approval queue",
  list_expiring_cnics: "Checking CNIC expiry dates",
  get_voter_list_summary: "Applying the voter-list rules",
  propose_whatsapp_reminders: "Drafting WhatsApp messages",
  propose_issue_document: "Preparing the approval",
  propose_record_payment: "Preparing the receipt",
};

const isUrdu = (t: string) => /[؀-ۿ]/.test(t);
let seq = 0;
const uid = () => `i${Date.now()}-${++seq}`;

/** AI Munshi: Claude with tools that run here, against the same records the screens show. */
export function MunshiPanel({ open, onClose, onOpen }: { open: boolean; onClose: () => void; onOpen: () => void }) {
  const { db, update } = useStore();
  const dbRef = useRef<Db>(db);
  dbRef.current = db;
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [done, setDone] = useState<Record<string, string>>({});
  const history = useRef<Anthropic.Beta.BetaMessageParam[]>([]);
  const notes = useRef<string[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const push = (...it: Item[]) => setItems((xs) => [...xs, ...it]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [items, busy]);

  useEffect(() => {
    if (open) setTimeout(() => inputRef.current?.focus(), 300);
  }, [open]);

  // other screens can hand Munshi a question: window.dispatchEvent(new CustomEvent("munshi:ask", { detail: "…" }))
  useEffect(() => {
    const h = (e: Event) => {
      const q = (e as CustomEvent<string>).detail;
      onOpen();
      if (q) void ask(q);
    };
    window.addEventListener("munshi:ask", h);
    return () => window.removeEventListener("munshi:ask", h);
  });

  function runOffline(text: string) {
    const { steps, answer } = offlineAnswer(dbRef.current, text);
    for (const s of steps) {
      record({ type: "tool", name: s.name });
      push({ id: uid(), kind: "step", text: STEP_LABEL[s.name] ?? s.name });
      if (s.out.card) push({ id: uid(), kind: "card", card: s.out.card });
    }
    push({ id: uid(), kind: "assistant", text: answer, offline: true });
  }

  async function ask(text: string) {
    const q = text.trim();
    if (!q || busy) return;
    setInput("");
    push({ id: uid(), kind: "user", text: q });
    record({ type: "asked", text: q });
    setBusy(true);
    try {
      if (offline) {
        runOffline(q);
        return;
      }
      const content: Anthropic.Beta.BetaContentBlockParam[] = [...notes.current.map((n) => ({ type: "text" as const, text: n })), { type: "text", text: q }];
      notes.current = [];
      const convo: Anthropic.Beta.BetaMessageParam[] = [...history.current, { role: "user", content }];

      for (let turn = 0; turn < 8; turn++) {
        const res = await fetch("/api/munshi", { method: "POST", headers: { "content-type": "application/json", "x-munshi-code": accessCode() }, body: JSON.stringify({ messages: convo }) });
        const data = (await res.json()) as { content?: Anthropic.Beta.BetaContentBlock[]; stop_reason?: string; offline?: boolean; reason?: string };
        if (data.offline || !data.content) {
          setOffline(data.reason ?? "AI Munshi is offline.");
          runOffline(q);
          return;
        }
        record({ type: "live" });
        // keep every block (thinking, fallback, tool_use) exactly as returned
        convo.push({ role: "assistant", content: data.content as Anthropic.Beta.BetaContentBlockParam[] });
        for (const b of data.content) if (b.type === "text" && b.text.trim()) push({ id: uid(), kind: "assistant", text: b.text });

        if (data.stop_reason === "refusal") {
          push({ id: uid(), kind: "assistant", text: "I can't help with that request." });
          break;
        }
        if (data.stop_reason === "pause_turn") continue;
        if (data.stop_reason !== "tool_use") break;

        const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
        for (const b of data.content) {
          if (b.type !== "tool_use") continue;
          record({ type: "tool", name: b.name });
          push({ id: uid(), kind: "step", text: STEP_LABEL[b.name] ?? b.name });
          const out = runTool(dbRef.current, b.name, (b.input ?? {}) as Record<string, unknown>);
          if (out.card) push({ id: uid(), kind: "card", card: out.card });
          results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out.result), is_error: out.isError || undefined });
        }
        convo.push({ role: "user", content: results });
      }
      history.current = convo;
    } catch {
      setOffline("AI Munshi could not reach the server.");
      runOffline(q);
    } finally {
      setBusy(false);
    }
  }

  function confirm(cardId: string, p: Proposal) {
    let text = "";
    let href: string | undefined;
    update((d) => {
      if (p.type === "reminders") {
        const n = sendReminders(d, p.memberIds, (m) => reminderText(d, m, p.language, p.purpose), p.purpose === "renewal" ? "Renewal reminder" : "Dues reminder");
        text = `${n} WhatsApp messages sent. Each member's history shows the reminder.`;
        href = "/whatsapp";
      } else if (p.type === "issue") {
        // the card may be stale: the request could have been issued elsewhere since
        const cur = d.services.find((s) => s.id === p.requestId);
        if (!cur || cur.status !== "Under review") {
          text = `Nothing changed: ${cur?.requestNo ?? "this request"} is already ${cur?.status.toLowerCase() ?? "gone"}.`;
          href = cur ? `/services/${cur.id}` : undefined;
          return;
        }
        const r = issueService(d, p.requestId);
        text = `${r.requestNo} approved and issued with a QR code.${r.channel === "WhatsApp" ? " The letter was sent to the member on WhatsApp." : ""}`;
        href = `/services/${r.id}`;
      } else {
        const inv = d.invoices.find((i) => i.id === p.invoiceId);
        if (!inv || (inv.status !== "Open" && inv.status !== "Part paid")) {
          text = `Nothing changed: ${inv?.invoiceNo ?? "this invoice"} is already ${inv?.status.toLowerCase() ?? "gone"}.`;
          return;
        }
        const v = recordPayment(d, p.invoiceId, p.mode);
        text = `${v.voucherNo} posted: ${rs(v.lines[0].debit)}.`;
        href = `/accounts/vouchers/${v.id}`;
      }
    });
    setDone((x) => ({ ...x, [cardId]: text }));
    push({ id: uid(), kind: "done", text, href });
    notes.current.push(`(Note from the app: ${CURRENT_USER.name} pressed Confirm. ${text})`);
  }

  function newChat() {
    setItems([]);
    history.current = [];
    notes.current = [];
    setDone({});
  }

  return (
    <>
      <div
        className={cn("fixed inset-0 z-40 bg-black/20 transition-opacity xl:hidden print:hidden", open ? "opacity-100" : "pointer-events-none opacity-0")}
        onClick={onClose}
      />
      <aside
        aria-hidden={!open}
        aria-label="AI Munshi"
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex w-full max-w-[440px] flex-col border-l border-line bg-surface shadow-2xl transition-transform duration-300 print:hidden",
          open ? "visible translate-x-0" : "invisible translate-x-full",
        )}
      >
        <header className="flex items-center gap-3 border-b border-line px-5 py-4">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-ai-soft text-ai">
            <Sparkles size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">AI Munshi</p>
            <p className="truncate text-[11px] text-muted">{offline ? "Offline mode · scripted answers from the same records" : "Answers from your Chamber's records only"}</p>
          </div>
          {items.length > 0 && (
            <button onClick={newChat} className="rounded-md p-1.5 text-muted hover:bg-canvas" aria-label="New conversation" title="New conversation">
              <RotateCcw size={16} />
            </button>
          )}
          <button onClick={onClose} className="rounded-md p-1.5 text-muted hover:bg-canvas" aria-label="Close AI Munshi">
            <X size={18} />
          </button>
        </header>

        {offline && (
          <div className="flex items-start gap-2 border-b border-line bg-warn-soft px-5 py-2 text-[11px] text-warn">
            <WifiOff size={13} className="mt-0.5 shrink-0" />
            <span className="flex-1">{offline}</span>
            <button className="underline" onClick={() => setOffline(null)}>
              Retry live
            </button>
          </div>
        )}

        <div ref={scroller} className="flex-1 space-y-3 overflow-y-auto px-5 py-5">
          {items.length === 0 && (
            <>
              <p className="text-sm text-ink">
                Assalam-o-Alaikum, <span className="font-medium">{CURRENT_USER.name.split(" ")[0]} sahib</span>. Ask me about members, dues, services or approvals, in
                English or Urdu.
              </p>
              <div className="space-y-2 pt-2">
                {SUGGESTED.map((s) => (
                  <button
                    key={s}
                    onClick={() => ask(s)}
                    dir={isUrdu(s) ? "rtl" : undefined}
                    className={cn(
                      "block w-full rounded-lg border border-line px-3 py-2.5 text-sm text-ink transition hover:border-ai/40 hover:bg-ai-soft/40",
                      isUrdu(s) ? "urdu text-right" : "text-left",
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </>
          )}

          {items.map((it) => {
            if (it.kind === "user")
              return (
                <div key={it.id} className="flex justify-end">
                  <p dir={isUrdu(it.text) ? "rtl" : undefined} className={cn("max-w-[85%] rounded-2xl rounded-br-sm bg-ink px-3.5 py-2 text-sm text-white", isUrdu(it.text) && "urdu")}>
                    {it.text}
                  </p>
                </div>
              );
            if (it.kind === "step")
              return (
                <p key={it.id} className="flex items-center gap-1.5 text-[11px] text-muted">
                  <CheckCircle2 size={12} className="text-ok" /> {it.text}
                </p>
              );
            if (it.kind === "assistant") return <Answer key={it.id} text={it.text} />;
            if (it.kind === "done")
              return (
                <div key={it.id} className="rounded-lg bg-ok-soft px-3 py-2 text-xs text-ok ring-1 ring-inset ring-ok/20">
                  {it.text} {it.href && <Link href={it.href} className="font-medium underline">Open</Link>}
                </div>
              );
            return <CardView key={it.id} card={it.card} done={it.card.kind === "proposal" ? done[it.card.id] : undefined} onConfirm={confirm} db={db} />;
          })}

          {busy && (
            <p className="flex items-center gap-2 text-xs text-muted">
              <Loader2 size={14} className="animate-spin text-ai" /> Checking the records…
            </p>
          )}
        </div>

        <footer className="border-t border-line p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
            className="flex items-center gap-2 rounded-lg bg-canvas px-3 py-1.5 ring-1 ring-inset ring-line focus-within:ring-2 focus-within:ring-ai/40"
          >
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              dir="auto"
              placeholder="Ask in English or Urdu…"
              className="h-8 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
              aria-label="Ask AI Munshi"
            />
            <button disabled={busy || !input.trim()} className="flex h-7 w-7 items-center justify-center rounded-md bg-ai text-white disabled:opacity-40" aria-label="Send">
              <ArrowUp size={15} />
            </button>
          </form>
          <p className="mt-2 flex items-center gap-1 text-[10px] text-muted">
            <ShieldCheck size={12} /> Every number links to its source record. Actions need your confirmation.
          </p>
        </footer>
      </aside>
    </>
  );
}

/** Minimal formatting for Munshi's replies: paragraphs, "- " bullets and **bold**. */
function Answer({ text }: { text: string }) {
  const ur = isUrdu(text);
  const bold = (s: string) => s.split(/(\*\*[^*]+\*\*)/g).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <strong key={i}>{p.slice(2, -2)}</strong> : p));
  const blocks: React.ReactNode[] = [];
  let bullets: string[] = [];
  const flush = () => {
    if (bullets.length) blocks.push(<ul key={blocks.length} className="list-disc space-y-1 ps-4">{bullets.map((b, i) => <li key={i}>{bold(b)}</li>)}</ul>);
    bullets = [];
  };
  for (const line of text.split("\n")) {
    const l = line.trim();
    if (/^[-*•]\s+/.test(l)) bullets.push(l.replace(/^[-*•]\s+/, ""));
    else {
      flush();
      if (l) blocks.push(<p key={blocks.length}>{bold(l.replace(/^#+\s*/, ""))}</p>);
    }
  }
  flush();
  return (
    <div dir={ur ? "rtl" : undefined} className={cn("space-y-2 text-sm leading-relaxed text-ink", ur && "urdu")}>
      {blocks}
    </div>
  );
}

function CardView({ card, done, onConfirm, db }: { card: Card; done?: string; onConfirm: (id: string, p: Proposal) => void; db: Db }) {
  if (card.kind === "stats")
    return (
      <div className="rounded-xl border border-line bg-canvas/50 p-3">
        <p className="text-xs font-semibold text-ink">{card.title}</p>
        {card.sub && <p className="text-[11px] text-muted">{card.sub}</p>}
        <div className="mt-2 grid grid-cols-2 gap-2">
          {card.items.map((x) => {
            const body = (
              <>
                <p className="text-[10px] text-muted">{x.label}</p>
                <p className="text-sm font-semibold text-ink">{x.value}</p>
              </>
            );
            return x.href ? (
              <Link key={x.label} href={x.href} className="rounded-lg bg-surface p-2 ring-1 ring-line transition hover:ring-brand/40">
                {body}
              </Link>
            ) : (
              <div key={x.label} className="rounded-lg bg-surface p-2 ring-1 ring-line">
                {body}
              </div>
            );
          })}
        </div>
        {card.rows && card.rows.length > 0 && (
          <div className="mt-3">
            {card.rowsTitle && <p className="mb-1 text-[10px] font-medium uppercase tracking-wide text-muted">{card.rowsTitle}</p>}
            <ul className="divide-y divide-line rounded-lg bg-surface ring-1 ring-line">
              {card.rows.map((r) => (
                <li key={r.label}>
                  <Row r={r} />
                </li>
              ))}
            </ul>
            {!!card.more && <p className="mt-1 text-[11px] text-muted">+{card.more} more</p>}
          </div>
        )}
      </div>
    );

  if (card.kind === "list")
    return (
      <div className="overflow-hidden rounded-xl border border-line">
        <div className="flex items-baseline justify-between gap-2 bg-canvas/60 px-3 py-2">
          <p className="truncate text-xs font-semibold text-ink">{card.title}</p>
          {card.sub && <p className="shrink-0 text-[11px] text-muted">{card.sub}</p>}
        </div>
        <ul className="divide-y divide-line">
          {card.rows.map((r, i) => (
            <li key={i}>
              <Row r={r} />
            </li>
          ))}
        </ul>
        {(card.more ?? 0) > 0 &&
          (card.href ? (
            <Link href={card.href} className="block border-t border-line px-3 py-2 text-[11px] font-medium text-brand">
              +{card.more} more · open the full list
            </Link>
          ) : (
            <p className="border-t border-line px-3 py-2 text-[11px] text-muted">+{card.more} more</p>
          ))}
      </div>
    );

  // proposal
  const p = card.action;
  return (
    <div className="overflow-hidden rounded-xl border border-ai/40 bg-ai-soft/30">
      <div className="px-3 pt-3">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-ai">Needs your confirmation</p>
        <p className="mt-0.5 text-sm font-semibold text-ink">{card.title}</p>
        <p className="mt-0.5 text-xs text-muted">{card.summary}</p>
      </div>
      {card.preview && (
        <div className="mx-3 mt-3 rounded-lg rounded-tl-sm bg-[#dcf8c6] px-3 py-2 text-[13px] text-[#111b21] shadow-sm">
          <p className="mb-1 text-[10px] text-[#667781]">Message preview · first recipient</p>
          <p dir={card.previewRtl ? "rtl" : undefined} className={cn(card.previewRtl && "urdu text-[14px] leading-[2]")}>
            {card.preview}
          </p>
        </div>
      )}
      {card.recipients && card.recipients.length > 0 && (
        <ul className="mx-3 mt-3 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
          {card.recipients.map((r, i) => (
            <li key={i}>
              <Row r={r} />
            </li>
          ))}
          {p.type === "reminders" && p.memberIds.length > card.recipients.length && (
            <li className="px-3 py-2 text-[11px] text-muted">
              +{p.memberIds.length - card.recipients.length} more ·{" "}
              {p.memberIds
                .slice(card.recipients.length, card.recipients.length + 3)
                .map((id) => memberById(db, id)?.firmName)
                .join(", ")}
              …
            </li>
          )}
        </ul>
      )}
      <div className="flex items-center justify-end gap-2 p-3">
        {done ? (
          <p className="flex items-center gap-1.5 text-xs font-medium text-ok">
            <CheckCircle2 size={14} /> Done
          </p>
        ) : (
          <button onClick={() => onConfirm(card.id, p)} className="h-8 rounded-lg bg-ai px-3 text-xs font-medium text-white shadow-sm hover:brightness-95">
            {card.confirmLabel}
          </button>
        )}
      </div>
    </div>
  );
}

function Row({ r }: { r: { label: string; sub?: string; value?: string; href?: string; tone?: "ok" | "warn" | "bad" } }) {
  const tone = r.tone === "bad" ? "text-bad" : r.tone === "warn" ? "text-warn" : r.tone === "ok" ? "text-ok" : "text-ink";
  const body = (
    <div className="flex items-center gap-2 px-3 py-2">
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium text-ink">{r.label}</p>
        {r.sub && <p className="truncate text-[10px] text-muted">{r.sub}</p>}
      </div>
      {r.value && <span className={cn("shrink-0 text-xs font-medium tabular-nums", tone)}>{r.value}</span>}
    </div>
  );
  return r.href ? (
    <Link href={r.href} className="block transition hover:bg-canvas/70">
      {body}
    </Link>
  ) : (
    body
  );
}
