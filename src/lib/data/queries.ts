// Read-only queries over the Db. The dashboard AND AI Munshi's tools use these,
// so every number on screen has exactly one source.

import { MEMBERSHIP_YEAR, RENEWAL_DEADLINE } from "./config";
import type { Db, Invoice, Member, Voucher } from "./types";

const DAY = 86400000;
export const daysBetween = (a: string, b: string) =>
  Math.round((new Date(b + "T00:00:00Z").getTime() - new Date(a + "T00:00:00Z").getTime()) / DAY);

export function memberById(db: Db, id: string) {
  return db.members.find((m) => m.id === id);
}

export function memberCounts(db: Db) {
  const by = (s: Member["status"]) => db.members.filter((m) => m.status === s).length;
  const inGood = db.members.filter((m) => m.status === "Active" || m.status === "Due for renewal");
  return {
    total: db.members.filter((m) => m.status !== "Applied" && m.status !== "Cancelled").length,
    active: by("Active"),
    due: by("Due for renewal"),
    defaulters: by("Defaulter"),
    suspended: by("Suspended"),
    applied: by("Applied"),
    corporate: inGood.filter((m) => m.memberClass === "Corporate").length,
    associate: inGood.filter((m) => m.memberClass === "Associate").length,
    female: inGood.filter((m) => m.gender === "Female").length,
    male: inGood.filter((m) => m.gender === "Male").length,
  };
}

/** Renewal progress for the upcoming membership year. */
export function renewalProgress(db: Db) {
  const renewalInvoices = db.invoices.filter(
    (i) => i.head === "Annual subscription" && i.ref === `Membership year ${MEMBERSHIP_YEAR}` && i.status !== "Cancelled",
  );
  const billed = renewalInvoices.reduce((s, i) => s + i.amount, 0);
  const collected = renewalInvoices.reduce((s, i) => s + i.paid, 0);
  const renewed = renewalInvoices.filter((i) => i.status === "Paid").length;
  return {
    year: MEMBERSHIP_YEAR,
    deadline: RENEWAL_DEADLINE,
    daysLeft: daysBetween(db.today, RENEWAL_DEADLINE),
    firms: renewalInvoices.length,
    renewed,
    pending: renewalInvoices.length - renewed,
    billed,
    collected,
    pct: renewalInvoices.length ? Math.round((renewed / renewalInvoices.length) * 100) : 0,
    invoiceIds: renewalInvoices.map((i) => i.id),
  };
}

export function outstandingFor(db: Db, memberId: string) {
  return db.invoices
    .filter((i) => i.memberId === memberId && (i.status === "Open" || i.status === "Part paid"))
    .reduce((s, i) => s + (i.amount - i.paid), 0);
}

export function defaulters(db: Db, filter?: { sector?: string; memberClass?: string }) {
  return db.members
    .filter((m) => m.status === "Defaulter")
    .filter((m) => !filter?.sector || m.sector.toLowerCase() === filter.sector.toLowerCase())
    .filter((m) => !filter?.memberClass || m.memberClass === filter.memberClass)
    .map((m) => ({ member: m, due: outstandingFor(db, m.id) }))
    .sort((a, b) => b.due - a.due);
}

export function expiringCnics(db: Db, withinDays = 90) {
  return db.members
    .filter((m) => m.status !== "Cancelled" && m.status !== "Applied")
    .map((m) => ({ member: m, days: daysBetween(db.today, m.rep.cnicExpiry) }))
    .filter((x) => x.days <= withinDays)
    .sort((a, b) => a.days - b.days);
}

export function pendingApprovals(db: Db) {
  return db.approvals.filter((a) => a.status === "Pending").sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1));
}

const receiptTypes = new Set(["BRV", "CRV"]);
function receiptAmount(v: Voucher) {
  return v.lines.reduce((s, l) => s + l.debit, 0);
}

/** Receipts posted between from..to (inclusive), optionally limited to income accounts. */
export function collections(db: Db, from: string, to: string, incomeAccounts?: string[]) {
  const vs = db.vouchers.filter(
    (v) =>
      receiptTypes.has(v.type) &&
      v.status === "Posted" &&
      v.date >= from &&
      v.date <= to &&
      (!incomeAccounts || v.lines.some((l) => l.credit > 0 && incomeAccounts.includes(l.account))),
  );
  return { total: vs.reduce((s, v) => s + receiptAmount(v), 0), count: vs.length, vouchers: vs };
}

export function monthRange(today: string) {
  return { from: today.slice(0, 8) + "01", to: today };
}

export function incomeByAccount(db: Db, from: string, to: string) {
  const map = new Map<string, number>();
  for (const v of db.vouchers) {
    if (v.status !== "Posted" || v.date < from || v.date > to) continue;
    for (const l of v.lines) if (l.credit > 0 && l.account.startsWith("4-")) map.set(l.account, (map.get(l.account) ?? 0) + l.credit);
  }
  return [...map.entries()]
    .map(([code, amount]) => ({ code, name: db.accounts.find((a) => a.code === code)?.name ?? code, amount }))
    .sort((a, b) => b.amount - a.amount);
}

/** Monthly collections for the last n months, oldest first. */
export function monthlyCollections(db: Db, n = 12) {
  const out: { month: string; total: number }[] = [];
  const [y, m] = db.today.split("-").map(Number);
  for (let k = n - 1; k >= 0; k--) {
    const d = new Date(Date.UTC(y, m - 1 - k, 1));
    const from = d.toISOString().slice(0, 10);
    const end = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
    out.push({ month: from.slice(0, 7), total: collections(db, from, end < db.today ? end : db.today).total });
  }
  return out;
}

export function memberLedger(db: Db, memberId: string) {
  type Row = { date: string; doc: string; text: string; debit: number; credit: number; balance: number };
  const rows: Omit<Row, "balance">[] = [];
  const invs = db.invoices.filter((i) => i.memberId === memberId && i.status !== "Cancelled");
  for (const i of invs) rows.push({ date: i.issueDate, doc: i.invoiceNo, text: `${i.head}${i.ref ? ` — ${i.ref}` : ""}`, debit: i.amount, credit: 0 });
  for (const v of db.vouchers.filter((v) => v.memberId === memberId && v.status === "Posted"))
    rows.push({ date: v.date, doc: v.voucherNo, text: `Receipt — ${v.mode ?? ""}`.trim(), debit: 0, credit: receiptAmount(v) });
  rows.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.debit > 0 ? -1 : 1));
  let bal = 0;
  return rows.map((r) => ({ ...r, balance: (bal += r.debit - r.credit) }));
}

export function servicesInRange(db: Db, from: string, to: string, type?: string) {
  return db.services.filter((s) => s.createdAt.slice(0, 10) >= from && s.createdAt.slice(0, 10) <= to && (!type || s.type === type));
}

export function openInvoices(db: Db, memberId: string): Invoice[] {
  return db.invoices.filter((i) => i.memberId === memberId && (i.status === "Open" || i.status === "Part paid"));
}

export function searchMembers(db: Db, q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return db.members;
  return db.members.filter(
    (m) =>
      m.firmName.toLowerCase().includes(s) ||
      m.memberNo.toLowerCase().includes(s) ||
      m.rep.name.toLowerCase().includes(s) ||
      m.rep.cnic.replace(/-/g, "").includes(s.replace(/-/g, "")) ||
      m.ntn.includes(s) ||
      m.sector.toLowerCase().includes(s) ||
      m.city.toLowerCase().includes(s),
  );
}

// ---------- Phase 1 additions ----------

/** Tamper-evident code printed under the QR on every issued document (deterministic per document). */
export function verifyCode(r: { id: string; requestNo: string; memberId: string }) {
  let h = 2166136261;
  for (const ch of `${r.id}|${r.requestNo}|${r.memberId}|amcci`) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i++) {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(i + 1, 3266489909);
    h ^= h >>> 13;
    out += A[(h >>> 0) % 32];
  }
  return `${out.slice(0, 4)}-${out.slice(4)}`;
}

export function findByVerifyCode(db: Db, code: string) {
  const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (c.length !== 8) return undefined;
  return db.services.find((s) => (s.status === "Issued" || s.status === "Rejected") && verifyCode(s).replace("-", "") === c);
}

export function accountName(db: Db, code: string) {
  return db.accounts.find((a) => a.code === code)?.name ?? code;
}

/** Trial balance from posted vouchers between from..to. */
export function trialBalance(db: Db, from: string, to: string) {
  const map = new Map<string, { debit: number; credit: number }>();
  for (const v of db.vouchers) {
    if (v.status !== "Posted" || v.date < from || v.date > to) continue;
    for (const l of v.lines) {
      const e = map.get(l.account) ?? { debit: 0, credit: 0 };
      e.debit += l.debit;
      e.credit += l.credit;
      map.set(l.account, e);
    }
  }
  return db.accounts
    .filter((a) => map.has(a.code))
    .map((a) => {
      const e = map.get(a.code)!;
      const net = e.debit - e.credit;
      return { ...a, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0 };
    });
}

export function memberServices(db: Db, memberId: string) {
  return db.services.filter((s) => s.memberId === memberId).sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function memberRoles(db: Db, memberId: string) {
  const committees = db.committees.filter((c) => c.memberIds.includes(memberId)).map((c) => ({ committee: c, chair: c.chairId === memberId }));
  const elections = db.elections.flatMap((e) => e.results.filter((r) => r.memberId === memberId).map((r) => ({ election: e, result: r })));
  return { committees, elections };
}

export function memberApprovals(db: Db, memberId: string) {
  return db.approvals.filter((a) => a.memberId === memberId).sort((a, b) => (a.submittedAt < b.submittedAt ? 1 : -1));
}

export function invoiceById(db: Db, id?: string) {
  return id ? db.invoices.find((i) => i.id === id) : undefined;
}

export function voucherForInvoice(db: Db, invoiceId?: string) {
  return invoiceId ? db.vouchers.find((v) => v.invoiceId === invoiceId && v.status === "Posted") : undefined;
}

// ---------- Phase 2 additions (AI Munshi) ----------

/** Firms whose renewal for the coming membership year is still unpaid. */
export function pendingRenewals(db: Db, filter?: { sector?: string; memberClass?: string }) {
  const ref = `Membership year ${MEMBERSHIP_YEAR}`;
  return db.invoices
    .filter((i) => i.head === "Annual subscription" && i.ref === ref && (i.status === "Open" || i.status === "Part paid"))
    .map((i) => ({ invoice: i, member: memberById(db, i.memberId)! }))
    .filter(({ member }) => member && member.status !== "Cancelled" && member.status !== "Suspended")
    .filter(({ member }) => !filter?.sector || member.sector.toLowerCase() === filter.sector.toLowerCase())
    .filter(({ member }) => !filter?.memberClass || member.memberClass === filter.memberClass)
    .map(({ invoice, member }) => ({ member, invoice, due: invoice.amount - invoice.paid }))
    .sort((a, b) => a.member.firmName.localeCompare(b.member.firmName));
}

export function sectors(db: Db) {
  return [...new Set(db.members.map((m) => m.sector))].sort();
}

/** Everything the Secretary General should look at today, in one place. */
export function todayBriefing(db: Db) {
  const month = monthRange(db.today);
  return {
    today: db.today,
    approvals: pendingApprovals(db),
    renewal: renewalProgress(db),
    collectedThisMonth: collections(db, month.from, month.to),
    defaulters: defaulters(db),
    cnicsExpiring: expiringCnics(db, 30),
    waitingOnWhatsApp: db.services.filter((s) => s.channel === "WhatsApp" && (s.status === "Under review" || s.status === "Payment pending")),
  };
}

export type VoterExclusion = "Dues not paid" | "Suspended" | "Cancelled / resigned" | "Application pending" | "Membership under minimum period" | "Representative CNIC expired";

/**
 * Rule-based voter list (SRS §6.2), applied to today's records as a preview.
 * A firm votes if its membership is valid, it is not suspended or cancelled, it has completed
 * the minimum membership period, and its authorized representative's CNIC is valid.
 */
export function voterList(db: Db, minYears: number) {
  const cutoff = db.today;
  const minJoin = `${Number(cutoff.slice(0, 4)) - minYears}${cutoff.slice(4)}`;
  const eligible: Member[] = [];
  const excluded: { member: Member; reasons: VoterExclusion[] }[] = [];
  for (const m of db.members) {
    const reasons: VoterExclusion[] = [];
    if (m.status === "Defaulter") reasons.push("Dues not paid");
    if (m.status === "Suspended") reasons.push("Suspended");
    if (m.status === "Cancelled") reasons.push("Cancelled / resigned");
    if (m.status === "Applied") reasons.push("Application pending");
    if (m.status !== "Applied" && m.status !== "Cancelled" && m.joinDate > minJoin) reasons.push("Membership under minimum period");
    if (m.status !== "Cancelled" && m.status !== "Applied" && m.rep.cnicExpiry < cutoff) reasons.push("Representative CNIC expired");
    if (reasons.length) excluded.push({ member: m, reasons });
    else eligible.push(m);
  }
  const byNo = (a: Member, b: Member) => (a.memberNo < b.memberNo ? -1 : 1);
  eligible.sort(byNo);
  excluded.sort((a, b) => byNo(a.member, b.member));
  const reasonCounts = {} as Record<VoterExclusion, number>;
  for (const e of excluded) for (const r of e.reasons) reasonCounts[r] = (reasonCounts[r] ?? 0) + 1;
  return {
    cutoff,
    minJoin,
    eligible,
    excluded,
    reasonCounts,
    byClass: {
      Corporate: eligible.filter((m) => m.memberClass === "Corporate").length,
      Associate: eligible.filter((m) => m.memberClass === "Associate").length,
    },
  };
}

/** Members who are not in good standing (for committee and voter warnings). */
export function standingIssues(db: Db, m: Member) {
  const out: string[] = [];
  if (m.status === "Defaulter") out.push("Defaulter");
  if (m.status === "Suspended") out.push("Suspended");
  if (m.status === "Cancelled") out.push("Cancelled");
  if (m.rep.cnicExpiry < db.today) out.push("CNIC expired");
  return out;
}
