"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BadgeCheck, CheckCheck, CreditCard, FileText, Send, Sparkles } from "lucide-react";
import { Avatar, Badge, Button, Card, CardHeader, Empty, PageHeader, RecordLink, inputCls } from "@/components/ui";
import { useStore } from "@/lib/store";
import { memberById, verifyCode } from "@/lib/data/queries";
import { issueService, waThreadFor } from "@/lib/data/actions";
import { memberSays, pay, QUICK_REPLIES } from "@/lib/whatsapp/bot";
import type { WaMessage } from "@/lib/data/types";
import { CHAMBER } from "@/lib/data/config";
import { cn, date, rs } from "@/lib/format";
import { statusTone } from "../services/services-view";

const isUrdu = (t: string) => /[؀-ۿ]/.test(t);
const time = (iso: string) => iso.slice(11, 16);

export default function WhatsAppDesk() {
  const { db, update } = useStore();
  const [sel, setSel] = useState<string>(() => db.wa.find((t) => t.id === "W3")?.id ?? db.wa[0]?.id ?? "");
  const [text, setText] = useState("");
  const [newMember, setNewMember] = useState("");
  const scroller = useRef<HTMLDivElement>(null);

  const thread = db.wa.find((t) => t.id === sel) ?? db.wa[0];
  const m = thread ? memberById(db, thread.memberId) : undefined;

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [thread?.messages.length, sel]);

  const send = (t: string) => {
    if (!m || !t.trim()) return;
    update((d) => memberSays(d, m.id, t.trim()));
    setText("");
  };

  const requests = m ? db.services.filter((s) => s.memberId === m.id && s.channel === "WhatsApp").slice(0, 4) : [];
  const vouchersToday = m ? db.vouchers.filter((v) => v.memberId === m.id && v.date === db.today) : [];
  const broadcastsToday = db.wa.reduce((n, t) => n + t.messages.filter((x) => x.via === "Broadcast" && x.at.startsWith(db.today)).length, 0);
  const activeMembers = db.members.filter((x) => (x.status === "Active" || x.status === "Due for renewal") && !db.wa.some((t) => t.memberId === x.id));

  return (
    <>
      <PageHeader
        title="WhatsApp Desk"
        sub={`Members ask in Urdu or English; AI Munshi answers from the records, takes payment and delivers letters · ${broadcastsToday} reminders sent today`}
      />

      <div className="grid grid-cols-1 gap-6 *:min-w-0 lg:grid-cols-[260px_minmax(0,400px)_1fr]">
        {/* conversations */}
        <Card className="h-fit">
          <CardHeader title="Conversations" sub={`${db.wa.length} members`} />
          <ul className="max-h-[560px] divide-y divide-line overflow-y-auto">
            {db.wa.map((t) => {
              const mm = memberById(db, t.memberId);
              const last = t.messages[t.messages.length - 1];
              return (
                <li key={t.id}>
                  <button onClick={() => setSel(t.id)} className={cn("flex w-full items-center gap-2.5 px-4 py-3 text-left transition", t.id === thread?.id ? "bg-brand-soft/60" : "hover:bg-canvas")}>
                    <Avatar name={mm?.rep.name ?? "?"} hue={mm?.photoHue} size={32} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-ink">{mm?.rep.name}</p>
                      <p className="truncate text-[11px] text-muted">{mm?.firmName}</p>
                      {last && (
                        <p dir="auto" className="truncate text-[11px] text-muted">
                          {last.via === "Broadcast" ? "📣 " : ""}
                          {last.text}
                        </p>
                      )}
                    </div>
                    {last && <span className="shrink-0 self-start text-[10px] text-muted">{last.at.startsWith(db.today) ? time(last.at) : date(last.at).slice(0, 6)}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
          <div className="border-t border-line p-3">
            <label className="text-[11px] font-medium text-muted">
              Demo: chat as another member
              <select
                value={newMember}
                onChange={(e) => {
                  const id = e.target.value;
                  setNewMember("");
                  if (!id) return;
                  const existing = db.wa.find((t) => t.memberId === id);
                  if (existing) return setSel(existing.id);
                  update((d) => void waThreadFor(d, id));
                  setSel(`W-${id}`);
                }}
                className={inputCls + " mt-1 h-8 text-xs"}
              >
                <option value="">Pick a member…</option>
                {activeMembers.slice(0, 60).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.rep.name} · {x.firmName}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </Card>

        {/* the member's phone */}
        <div className="mx-auto w-full max-w-[400px]">
          {thread && m ? (
            <div className="overflow-hidden rounded-[28px] border-[6px] border-[#1f2c33] bg-[#efeae2] shadow-xl">
              <div className="flex items-center gap-2.5 bg-wa-dark px-3 py-2.5 text-white">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[11px] font-bold text-brand">AM</span>
                <div className="min-w-0 flex-1 leading-tight">
                  <p className="flex items-center gap-1 truncate text-sm font-medium">
                    {CHAMBER.short} <BadgeCheck size={14} className="text-[#25d366]" />
                  </p>
                  <p className="truncate text-[11px] text-white/70">Official account · replies by AI Munshi</p>
                </div>
              </div>
              <p className="bg-[#ffeecd] px-3 py-1 text-center text-[10px] text-[#54656f]">
                Phone of {m.rep.name} ({m.rep.mobile}) · {m.firmName}
              </p>

              <div ref={scroller} className="h-[440px] space-y-1.5 overflow-y-auto px-3 py-3">
                {thread.messages.length === 0 && <p className="mt-10 text-center text-xs text-[#54656f]">No messages yet. Type below as the member.</p>}
                {thread.messages.map((msg) => (
                  <Bubble
                    key={msg.id}
                    msg={msg}
                    onPay={(invId) => update((d) => pay(d, m.id, true, invId))}
                    paid={!!msg.attachment?.refId && msg.attachment.kind === "payment" && db.invoices.find((i) => i.id === msg.attachment!.refId)?.status === "Paid"}
                  />
                ))}
              </div>

              <div className="space-y-2 bg-[#f0f2f5] px-2.5 py-2">
                <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
                  {QUICK_REPLIES.map((q) => (
                    <button
                      key={q}
                      onClick={() => send(q)}
                      dir="auto"
                      className={cn("shrink-0 rounded-full bg-white px-3 py-1 text-[11px] text-[#111b21] shadow-sm hover:bg-[#e9edef]", isUrdu(q) && "urdu")}
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    send(text);
                  }}
                  className="flex items-center gap-2"
                >
                  <input
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    dir="auto"
                    placeholder={`Type as ${m.rep.name.split(" ")[0]}…`}
                    className="h-9 flex-1 rounded-full bg-white px-4 text-sm text-[#111b21] outline-none"
                    aria-label="Message as the member"
                  />
                  <button disabled={!text.trim()} className="flex h-9 w-9 items-center justify-center rounded-full bg-wa-dark text-white disabled:opacity-50" aria-label="Send">
                    <Send size={15} />
                  </button>
                </form>
              </div>
            </div>
          ) : (
            <Card>
              <Empty>No conversations yet.</Empty>
            </Card>
          )}
        </div>

        {/* what happened in the ERP */}
        <div className="space-y-4">
          <Card>
            <CardHeader title="Behind the scenes" sub="What the ERP did with this chat, with no data entry by staff" action={<Sparkles size={16} className="text-ai" />} />
            {m ? (
              <div className="space-y-4 p-5 text-sm">
                <div className="flex items-center gap-3">
                  <Avatar name={m.firmName} hue={m.photoHue} size={36} />
                  <div className="min-w-0">
                    <RecordLink href={`/members/${m.id}`}>{m.firmName}</RecordLink>
                    <p className="text-xs text-muted">
                      {m.memberNo} · {m.status} · matched by registered mobile {m.rep.mobile}
                    </p>
                  </div>
                </div>

                {requests.length === 0 ? (
                  <p className="text-xs text-muted">No requests from this chat yet. Try “مجھے جرمنی کے لیے ویزا لیٹر چاہیے”.</p>
                ) : (
                  <ul className="space-y-3">
                    {requests.map((r) => {
                      const inv = db.invoices.find((i) => i.id === r.invoiceId);
                      const v = db.vouchers.find((x) => x.invoiceId === r.invoiceId && x.status === "Posted");
                      return (
                        <li key={r.id} className="rounded-lg border border-line p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <RecordLink href={`/services/${r.id}`}>{r.requestNo}</RecordLink>
                            <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                          </div>
                          <p className="mt-1 text-xs text-muted">
                            {r.type}
                            {r.country ? ` — ${r.country}` : ""}
                          </p>
                          <ol className="mt-2 space-y-1 text-xs">
                            <Step ok text={`Member verified: ${m.status}`} />
                            <Step ok={!!inv} text={inv ? `Invoice ${inv.invoiceNo} raised · ${rs(inv.amount)}` : "Invoice"} />
                            <Step
                              ok={!!v}
                              text={
                                v ? (
                                  <>
                                    Paid by {v.mode} · <RecordLink href={`/accounts/vouchers/${v.id}`}>{v.voucherNo}</RecordLink> posted automatically
                                  </>
                                ) : (
                                  "Waiting for payment"
                                )
                              }
                            />
                            <Step ok={r.status === "Issued"} text={r.status === "Issued" ? `Approved by ${r.approvedBy} · QR ${verifyCode(r)}` : r.status === "Under review" ? "Waiting for the Secretary General" : "Approval"} />
                            <Step ok={r.status === "Issued"} text={r.status === "Issued" ? "Letter delivered on WhatsApp" : "Letter delivery"} />
                          </ol>
                          {r.status === "Under review" && (
                            <div className="mt-3 flex flex-wrap gap-2">
                              <Button size="sm" onClick={() => update((d) => void issueService(d, r.id))}>
                                Approve and issue
                              </Button>
                              <Link href={`/services/${r.id}`} className="inline-flex h-8 items-center rounded-lg px-3 text-xs font-medium text-ink ring-1 ring-inset ring-line hover:bg-canvas">
                                Review letter
                              </Link>
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}

                {vouchersToday.length > 0 && (
                  <div>
                    <p className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">Posted today</p>
                    {vouchersToday.map((v) => (
                      <p key={v.id} className="text-xs">
                        <RecordLink href={`/accounts/vouchers/${v.id}`}>{v.voucherNo}</RecordLink> · {rs(v.lines[0].debit)} · {v.mode}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <Empty>Pick a conversation.</Empty>
            )}
          </Card>
          <p className="px-1 text-[11px] leading-relaxed text-muted">
            Demo note: this is a WhatsApp simulator. In production the same flow runs on the WhatsApp Business API with the Chamber&apos;s verified number.
          </p>
        </div>
      </div>
    </>
  );
}

function Step({ ok, text }: { ok: boolean; text: React.ReactNode }) {
  return (
    <li className="flex items-start gap-1.5">
      <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", ok ? "bg-ok" : "bg-line")} />
      <span className={ok ? "text-ink" : "text-muted"}>{text}</span>
    </li>
  );
}

function Bubble({ msg, onPay, paid }: { msg: WaMessage; onPay: (invoiceId?: string) => void; paid: boolean }) {
  const mine = msg.from === "member"; // this is the member's phone
  const ur = isUrdu(msg.text);
  return (
    <div className={cn("flex", mine ? "justify-end" : "justify-start")}>
      <div className={cn("max-w-[85%] rounded-lg px-2.5 py-1.5 text-[13px] text-[#111b21] shadow-sm", mine ? "rounded-tr-none bg-[#d9fdd3]" : "rounded-tl-none bg-white")}>
        {msg.via === "Broadcast" && <p className="mb-0.5 text-[10px] font-medium text-wa-dark">Reminder</p>}
        <p dir={ur ? "rtl" : "auto"} className={cn("whitespace-pre-line", ur && "urdu text-[14px] leading-[2]")}>
          {msg.text}
        </p>
        {msg.attachment?.kind === "payment" && (
          <button
            onClick={() => !paid && onPay(msg.attachment?.refId)}
            disabled={paid}
            className={cn("mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-md border-t border-black/5 py-1.5 text-[12px] font-medium", paid ? "text-[#667781]" : "text-[#027eb5] hover:bg-black/5")}
          >
            <CreditCard size={13} /> {paid ? "Paid" : msg.attachment.label}
          </button>
        )}
        {msg.attachment?.kind === "letter" && (
          <Link href={`/services/${msg.attachment.refId}`} target="_blank" className="mt-1.5 flex items-center gap-2 rounded-md bg-[#f5f6f6] px-2 py-2 hover:bg-[#eceeef]">
            <span className="flex h-8 w-7 items-center justify-center rounded bg-bad text-white">
              <FileText size={14} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] font-medium">{msg.attachment.label}</span>
              <span className="block text-[10px] text-[#667781]">PDF · with verification QR</span>
            </span>
          </Link>
        )}
        <p className="mt-0.5 flex items-center justify-end gap-1 text-[10px] text-[#667781]">
          {time(msg.at)}
          {!mine && <CheckCheck size={13} className={msg.status === "read" ? "text-[#53bdeb]" : ""} />}
        </p>
      </div>
    </div>
  );
}
