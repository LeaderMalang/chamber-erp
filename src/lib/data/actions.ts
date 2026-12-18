// State-changing operations. The screens call these today and AI Munshi will call
// the same ones (after the user confirms), so a voucher posted from chat is identical
// to one posted from the form. Each one mutates a draft Db inside store.update().

import { CURRENT_USER, FEES, MEMBERSHIP_YEAR } from "./config";
import { incomeAccountFor } from "./seed";
import { memberById } from "./queries";
import type { Approval, Db, DiaryEntry, HistoryEvent, Invoice, Member, ServiceRequest, Traveller, Voucher, WaMessage } from "./types";

const pad = (n: number, w: number) => String(n).padStart(w, "0");

/** Demo clock: the demo's date with the real wall-clock time. */
export function nowIso(db: Db) {
  const t = new Date();
  return `${db.today}T${pad(t.getHours(), 2)}:${pad(t.getMinutes(), 2)}:00`;
}

const fyOf = (d: string) => (d.slice(5, 7) >= "07" ? Number(d.slice(0, 4)) : Number(d.slice(0, 4)) - 1);

/** Next number in a series like BRV-2026-0874, by scanning what exists. */
function nextNo(existing: string[], prefix: string, width: number) {
  let max = 0;
  for (const s of existing) if (s.startsWith(prefix)) max = Math.max(max, Number(s.slice(prefix.length)) || 0);
  return `${prefix}${pad(max + 1, width)}`;
}

function addHistory(db: Db, e: Omit<HistoryEvent, "id">) {
  db.history.unshift({ id: `H${Date.now()}${Math.floor(Math.random() * 1000)}`, ...e });
}

function audit(db: Db, action: string, record: string, detail?: string, user = CURRENT_USER.name) {
  db.audit.unshift({ id: `L${Date.now()}${Math.floor(Math.random() * 1000)}`, at: nowIso(db), user, action, record, detail });
}

export type PayMode = NonNullable<Voucher["mode"]>;

/** Record a payment against an invoice: posts the receipt voucher automatically. Returns the voucher. */
export function recordPayment(db: Db, invoiceId: string, mode: PayMode, by = CURRENT_USER.name): Voucher {
  const inv = db.invoices.find((i) => i.id === invoiceId);
  if (!inv) throw new Error("Invoice not found");
  const m = memberById(db, inv.memberId)!;
  const amount = inv.amount - inv.paid;
  if (amount <= 0) throw new Error("Invoice already paid");
  const isCash = mode === "Cash";
  const type = isCash ? "CRV" : "BRV";
  const fy = fyOf(db.today);
  const voucherNo = nextNo(db.vouchers.map((v) => v.voucherNo), `${type}-${fy}-`, 4);
  const bank = isCash ? "1-01-001" : mode === "Bank deposit" || mode === "Cheque" ? "1-02-001" : "1-02-002";
  const v: Voucher = {
    id: `V${Date.now()}`,
    voucherNo,
    type,
    date: db.today,
    narration: `${inv.head} — ${m.firmName} (${m.memberNo}) against ${inv.invoiceNo}`,
    lines: [
      { account: bank, debit: amount, credit: 0 },
      { account: incomeAccountFor(inv.head, m.memberClass), debit: 0, credit: amount },
    ],
    memberId: m.id,
    invoiceId: inv.id,
    source: inv.head.includes("subscription") || inv.head.includes("Admission") || inv.head.includes("surcharge") ? "Membership" : "Services",
    status: "Posted",
    preparedBy: by,
    approvedBy: "Auto-posted (rule: receipt against invoice)",
    mode,
  };
  db.vouchers.unshift(v);
  inv.paid = inv.amount;
  inv.status = "Paid";

  // membership status follows the money
  if (inv.head === "Annual subscription" && inv.ref === `Membership year ${MEMBERSHIP_YEAR}`) {
    m.expiryDate = `${MEMBERSHIP_YEAR}-12-31`;
    if (m.status === "Due for renewal") m.status = "Active";
    addHistory(db, { memberId: m.id, date: db.today, area: "Membership", text: `Renewed membership for ${MEMBERSHIP_YEAR}`, ref: voucherNo });
  }
  if (m.status === "Defaulter" && !db.invoices.some((i) => i.memberId === m.id && i.ref !== `Membership year ${MEMBERSHIP_YEAR}` && (i.status === "Open" || i.status === "Part paid"))) {
    m.status = "Due for renewal";
    addHistory(db, { memberId: m.id, date: db.today, area: "Membership", text: "Arrears cleared — Defaulter status lifted", ref: voucherNo });
  }
  addHistory(db, { memberId: m.id, date: db.today, area: "Finance", text: `Paid Rs. ${amount.toLocaleString("en-PK")} (${inv.head}) by ${mode}, receipt ${voucherNo}`, ref: voucherNo });
  audit(db, "Posted voucher", voucherNo, `${inv.invoiceNo} · ${m.firmName}`, by);
  return v;
}

/** The sitting President (winner of the latest election) signs as an officer. */
export function presidentName(db: Db) {
  const latest = db.elections[db.elections.length - 1];
  const win = latest?.results.find((r) => r.post === "President" && r.outcome === "Won");
  const m = win ? memberById(db, win.memberId) : undefined;
  return m ? m.rep.name : "President";
}

function closeApproval(db: Db, a: Approval, status: "Approved" | "Rejected", note?: string) {
  a.status = status;
  a.decidedAt = nowIso(db);
  a.signedBy = [...(a.signedBy ?? []), CURRENT_USER.name];
  if (note) a.note = note;
}

/** Approve a service request and issue the document. */
export function issueService(db: Db, reqId: string): ServiceRequest {
  const r = db.services.find((s) => s.id === reqId)!;
  if (r.status === "Issued") return r; // never issue (or send) the same letter twice
  r.status = "Issued";
  r.approvedBy = CURRENT_USER.name;
  r.issuedAt = nowIso(db);
  const a = db.approvals.find((x) => x.refId === reqId && x.status === "Pending");
  if (a) closeApproval(db, a, "Approved");
  const what =
    r.type === "Visa recommendation letter"
      ? `Visa recommendation letter issued for ${r.country} (${r.travellers?.length ?? 1} traveller${(r.travellers?.length ?? 1) > 1 ? "s" : ""}), letter no. ${r.requestNo}`
      : r.type === "Certificate of Origin"
        ? `Certificate of Origin issued for shipment to ${r.country}, no. ${r.requestNo}`
        : `${r.type} issued, no. ${r.requestNo}`;
  addHistory(db, { memberId: r.memberId, date: db.today, area: "Services", text: what, ref: r.requestNo });
  audit(db, "Approved & issued", r.requestNo, r.type);
  if (r.channel === "WhatsApp") {
    waSend(db, r.memberId, {
      text: `مبارک ہو! آپ کا ${r.type === "Visa recommendation letter" ? "ویزا سفارشی خط" : "سرٹیفکیٹ"} ${r.requestNo} منظور ہو گیا ہے۔ اس پر QR کوڈ ہے جس سے سفارت خانہ اس کی تصدیق کر سکتا ہے۔`,
      via: "AI Munshi",
      attachment: { kind: "letter", label: `${r.requestNo}.pdf`, refId: r.id },
    });
  }
  return r;
}

export function rejectService(db: Db, reqId: string, reason: string) {
  const r = db.services.find((s) => s.id === reqId)!;
  r.status = "Rejected";
  r.rejectedReason = reason;
  const a = db.approvals.find((x) => x.refId === reqId && x.status === "Pending");
  if (a) closeApproval(db, a, "Rejected", reason);
  addHistory(db, { memberId: r.memberId, date: db.today, area: "Services", text: `${r.type} ${r.requestNo} returned: ${reason}`, ref: r.requestNo });
  audit(db, "Rejected", r.requestNo, reason);
}

/** Decide any approval. Two-officer items stay pending until a second, different officer signs. */
export function decideApproval(db: Db, approvalId: string, decision: "Approved" | "Rejected", signer = CURRENT_USER.name, note?: string) {
  const a = db.approvals.find((x) => x.id === approvalId);
  if (!a || a.status !== "Pending") return { done: false as const, reason: "Not pending" };

  if (a.kind === "Service request" && a.refId) {
    if (decision === "Approved") issueService(db, a.refId);
    else rejectService(db, a.refId, note ?? "Returned by Secretary General");
    return { done: true as const };
  }

  if (a.level === "President" && signer !== presidentName(db))
    return { done: false as const, reason: "Only the President can decide this item." };

  if (a.level === "Two-officer" && decision === "Approved") {
    const signed = a.signedBy ?? [];
    if (signed.includes(signer)) return { done: false as const, reason: `${signer} has already signed. A second officer must sign.` };
    a.signedBy = [...signed, signer];
    audit(db, "Signed (two-officer)", a.title, `${a.signedBy.length} of 2`, signer);
    if (a.signedBy.length < 2) return { done: false as const, reason: "Waiting for second officer" };
    a.status = "Approved";
    a.decidedAt = nowIso(db);
  } else {
    a.status = decision;
    a.decidedAt = nowIso(db);
    a.signedBy = [...(a.signedBy ?? []), signer];
    if (note) a.note = note;
    audit(db, decision, a.title, a.kind, signer);
  }
  if (decision === "Rejected" || !a.memberId) return { done: true as const };

  const m = memberById(db, a.memberId)!;
  switch (a.kind) {
    case "New membership":
      admitMember(db, m);
      break;
    case "Fee waiver": {
      const inv = db.invoices.find((i) => i.memberId === m.id && i.head === "Late renewal surcharge" && i.status === "Open");
      if (inv) {
        inv.status = "Cancelled";
        addHistory(db, { memberId: m.id, date: db.today, area: "Finance", text: `Late surcharge ${inv.invoiceNo} waived (two-officer approval: ${a.signedBy!.join(", ")})`, ref: inv.invoiceNo });
      }
      break;
    }
    case "Document review":
      m.rep.cnicExpiry = `${Number(db.today.slice(0, 4)) + 10}-${db.today.slice(5)}`;
      addHistory(db, { memberId: m.id, date: db.today, area: "Membership", text: `Renewed CNIC of ${m.rep.name} verified and accepted` });
      break;
    case "Status change":
      if (a.targetStatus) {
        m.status = a.targetStatus;
        addHistory(db, {
          memberId: m.id,
          date: db.today,
          area: "Membership",
          text: `Membership ${a.targetStatus.toLowerCase()} (${a.note ?? "no reason given"}). Approved by ${a.signedBy!.join(" and ")}. Record kept read-only`,
        });
      }
      break;
    case "Change request":
      addHistory(db, { memberId: m.id, date: db.today, area: "Membership", text: `Change of authorized representative approved (previous: ${m.rep.name}; record kept)` });
      break;
  }
  return { done: true as const };
}

function admitMember(db: Db, m: Member) {
  const year = db.today.slice(0, 4);
  const cls = m.memberClass[0];
  const serial = Math.max(0, ...db.members.filter((x) => x.memberNo.startsWith("CH/")).map((x) => Number(x.memberNo.split("/")[3]) || 0)) + 1;
  m.memberNo = `CH/${cls}/${year}/${pad(serial, 5)}`;
  m.status = "Due for renewal";
  m.joinDate = db.today;
  m.expiryDate = `${year}-12-31`;
  const inv: Invoice = {
    id: `I${Date.now()}`,
    invoiceNo: nextNo(db.invoices.map((i) => i.invoiceNo), `INV-${year}-`, 5),
    memberId: m.id,
    head: "Annual subscription",
    amount: FEES[m.memberClass].annual,
    issueDate: db.today,
    dueDate: `${MEMBERSHIP_YEAR - 1}-12-31`,
    paid: 0,
    status: "Open",
    ref: `Membership year ${MEMBERSHIP_YEAR}`,
  };
  db.invoices.push(inv);
  addHistory(db, { memberId: m.id, date: db.today, area: "Membership", text: `Admitted as ${m.memberClass} member, membership no. ${m.memberNo}`, ref: m.memberNo });
  addHistory(db, { memberId: m.id, date: db.today, area: "Finance", text: `Invoice ${inv.invoiceNo} raised: annual subscription ${MEMBERSHIP_YEAR}`, ref: inv.invoiceNo });
}

/** Status changes are requests, never direct edits, and nothing is ever deleted. */
export function requestStatusChange(db: Db, memberId: string, to: "Suspended" | "Cancelled", reason: string) {
  const m = memberById(db, memberId)!;
  db.approvals.unshift({
    id: `A${Date.now()}`,
    kind: "Status change",
    targetStatus: to,
    title: `${to === "Suspended" ? "Suspend" : "Cancel"} membership — ${m.firmName}`,
    memberId,
    submittedAt: nowIso(db),
    submittedBy: CURRENT_USER.name,
    level: to === "Cancelled" ? "Two-officer" : "President",
    status: "Pending",
    note: reason,
    signedBy: [CURRENT_USER.name],
  });
  audit(db, "Requested status change", m.memberNo, `${to}: ${reason}`);
}

// ---------- WhatsApp ----------

export function waThreadFor(db: Db, memberId: string) {
  let th = db.wa.find((t) => t.memberId === memberId);
  if (!th) {
    const m = memberById(db, memberId)!;
    th = { id: `W-${memberId}`, memberId, phone: m.rep.mobile, messages: [] };
    db.wa.unshift(th);
  }
  return th;
}

let waSeq = 0;
export function waSend(db: Db, memberId: string, msg: Omit<WaMessage, "id" | "at" | "from"> & { from?: WaMessage["from"] }) {
  const th = waThreadFor(db, memberId);
  const m: WaMessage = { id: `${th.id}-${Date.now()}-${++waSeq}`, at: nowIso(db), from: msg.from ?? "chamber", status: msg.from === "member" ? undefined : "delivered", ...msg };
  th.messages.push(m);
  // keep the most recent conversation on top of the desk
  db.wa = [th, ...db.wa.filter((t) => t.id !== th.id)];
  return m;
}

/** A member asks for a service (WhatsApp / portal / counter). Raises the invoice; the request waits for payment. */
export function createServiceRequest(
  db: Db,
  p: { memberId: string; type: ServiceRequest["type"]; channel: ServiceRequest["channel"]; country?: string; purpose?: string; travelDates?: string; travellers?: Traveller[] },
): ServiceRequest {
  const m = memberById(db, p.memberId)!;
  const year = db.today.slice(0, 4);
  const prefix = p.type === "Visa recommendation letter" ? "VL" : p.type === "Certificate of Origin" ? "CO" : p.type === "Document attestation" ? "AT" : "MV";
  const fee =
    p.type === "Visa recommendation letter" ? FEES.visaLetter : p.type === "Certificate of Origin" ? FEES.certificateOfOrigin : p.type === "Document attestation" ? FEES.attestation : FEES.verificationLetter;
  const requestNo = nextNo(db.services.map((x) => x.requestNo), `${prefix}/${year}/`, 4);
  const inv: Invoice = {
    id: `I${Date.now()}`,
    invoiceNo: nextNo(db.invoices.map((i) => i.invoiceNo), `INV-${year}-`, 5),
    memberId: m.id,
    head: p.type === "Visa recommendation letter" ? "Visa recommendation letter" : p.type === "Certificate of Origin" ? "Certificate of Origin" : "Document attestation",
    amount: fee,
    issueDate: db.today,
    dueDate: db.today,
    paid: 0,
    status: "Open",
    ref: requestNo,
  };
  db.invoices.push(inv);
  const r: ServiceRequest = {
    id: `R${Date.now()}`,
    requestNo,
    type: p.type,
    memberId: m.id,
    status: "Payment pending",
    createdAt: nowIso(db),
    channel: p.channel,
    country: p.country,
    purpose: p.purpose,
    travelDates: p.travelDates,
    travellers: p.travellers,
    fee,
    invoiceId: inv.id,
  };
  db.services.unshift(r);
  audit(db, "Request received", requestNo, `${p.type} via ${p.channel}`, p.channel === "WhatsApp" ? "AI Munshi (WhatsApp)" : CURRENT_USER.name);
  return r;
}

/** Payment for a service request: posts the voucher, then sends the request to the Secretary General. */
export function payServiceRequest(db: Db, reqId: string, mode: PayMode) {
  const r = db.services.find((s) => s.id === reqId)!;
  const v = recordPayment(db, r.invoiceId!, mode, mode === "Cash" ? CURRENT_USER.name : "Gateway (auto)");
  r.status = "Under review";
  const m = memberById(db, r.memberId)!;
  db.approvals.unshift({
    id: `A${Date.now()}`,
    kind: "Service request",
    title: `${r.type}${r.country ? ` — ${r.country}` : ""} for ${m.firmName}`,
    memberId: m.id,
    refId: r.id,
    amount: r.fee,
    submittedAt: nowIso(db),
    submittedBy: r.channel === "WhatsApp" ? "AI Munshi (WhatsApp)" : "Fahad Rasheed",
    level: "Secretary General",
    status: "Pending",
  });
  return v;
}

/** Send a WhatsApp message to many members (renewal or dues reminders). Logged on each member's history. */
export function sendReminders(db: Db, memberIds: string[], text: (m: Member) => string, label: string) {
  let n = 0;
  for (const id of memberIds) {
    const m = memberById(db, id);
    if (!m) continue;
    waSend(db, id, { text: text(m), via: "Broadcast" });
    addHistory(db, { memberId: id, date: db.today, area: "Correspondence", text: `${label} sent on WhatsApp to ${m.rep.mobile}` });
    n++;
  }
  audit(db, "Sent WhatsApp reminders", label, `${n} members`);
  return n;
}

const DIARY_FLOW: Record<DiaryEntry["status"], DiaryEntry["status"] | undefined> = {
  Received: "Marked",
  Marked: "Under process",
  "Under process": "Replied",
  Replied: "Filed",
  Filed: undefined,
  Dispatched: "Filed",
};
export const nextDiaryStatus = (s: DiaryEntry["status"]) => DIARY_FLOW[s];

/** Record a letter in the inward/outward diary with the next automatic number. Nothing is ever deleted. */
export function addDiaryEntry(db: Db, p: { direction: DiaryEntry["direction"]; party: string; subject: string; markedTo: string; memberId?: string }) {
  const yr = db.today.slice(0, 4);
  const prefix = `CH/${p.direction === "Inward" ? "IN" : "OUT"}/${yr}/`;
  const diaryNo = nextNo(db.diary.map((d) => d.diaryNo), prefix, 6);
  const entry: DiaryEntry = {
    id: `D${Date.now()}`,
    diaryNo,
    direction: p.direction,
    date: db.today,
    party: p.party,
    subject: p.subject,
    markedTo: p.markedTo,
    status: p.direction === "Inward" ? "Received" : "Dispatched",
    memberId: p.memberId,
  };
  db.diary.unshift(entry);
  if (p.memberId) addHistory(db, { memberId: p.memberId, date: db.today, area: "Correspondence", text: `${p.direction} letter ${diaryNo}: ${p.subject}` });
  audit(db, `Diary entry ${p.direction.toLowerCase()}`, diaryNo, `${p.party} — ${p.subject}`);
  return entry;
}

/** Move a diary entry one step along its lifecycle (logged). */
export function advanceDiary(db: Db, id: string) {
  const d = db.diary.find((x) => x.id === id);
  const next = d && nextDiaryStatus(d.status);
  if (!d || !next) return;
  const from = d.status;
  d.status = next;
  audit(db, "Diary status changed", d.diaryNo, `${from} → ${next}`);
}
