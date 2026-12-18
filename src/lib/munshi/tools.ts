// AI Munshi's tools. They run in the browser against the same Db the screens use,
// so every number Munshi says comes from a query, and every card links to its record.
// Tools that change something only *propose*: the user confirms on a card.

import type Anthropic from "@anthropic-ai/sdk";
import { CHAMBER, FEES, MEMBERSHIP_YEAR, NEXT_ELECTION, RENEWAL_DEADLINE } from "../data/config";
import {
  collections,
  defaulters,
  expiringCnics,
  incomeByAccount,
  memberById,
  memberRoles,
  openInvoices,
  outstandingFor,
  pendingApprovals,
  pendingRenewals,
  searchMembers,
  sectors,
  servicesInRange,
  todayBriefing,
  voterList,
  voucherForInvoice,
} from "../data/queries";
import type { Db, Member } from "../data/types";
import { date, rs } from "../format";

// ---------- cards the panel renders ----------

export type CardRow = { label: string; sub?: string; value?: string; href?: string; tone?: "ok" | "warn" | "bad" };
export type Card =
  | { kind: "list"; title: string; sub?: string; rows: CardRow[]; more?: number; href?: string }
  | { kind: "stats"; title: string; sub?: string; items: { label: string; value: string; href?: string }[]; rows?: CardRow[]; rowsTitle?: string; more?: number }
  | { kind: "proposal"; id: string; title: string; summary: string; preview?: string; previewRtl?: boolean; recipients?: CardRow[]; action: Proposal; confirmLabel: string };

export type Proposal =
  | { type: "reminders"; memberIds: string[]; language: "ur" | "en"; purpose: "renewal" | "dues" }
  | { type: "issue"; requestId: string }
  | { type: "payment"; invoiceId: string; mode: "1Link" | "Cash" | "Cheque" | "Bank deposit" };

export type ToolOutput = { result: unknown; card?: Card; isError?: boolean };

// ---------- message templates (numbers filled from data, never written by the model) ----------

const URDU_MONTHS = ["جنوری", "فروری", "مارچ", "اپریل", "مئی", "جون", "جولائی", "اگست", "ستمبر", "اکتوبر", "نومبر", "دسمبر"];
const urduDate = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${URDU_MONTHS[m - 1]} ${y}`;
};
const honorific = (m: Member, lang: "ur" | "en") => (lang === "ur" ? (m.rep.gender === "Female" ? "صاحبہ" : "صاحب") : m.rep.gender === "Female" ? "Ms." : "Mr.");

export function reminderText(db: Db, m: Member, language: "ur" | "en", purpose: "renewal" | "dues") {
  const due = purpose === "renewal" ? (pendingRenewals(db).find((x) => x.member.id === m.id)?.due ?? FEES[m.memberClass].annual) : outstandingFor(db, m.id);
  if (language === "ur") {
    return purpose === "renewal"
      ? `محترم ${m.rep.name} ${honorific(m, "ur")}، ${m.firmName} (${m.memberNo}) کی سال ${MEMBERSHIP_YEAR} کی ممبرشپ کی تجدید ابھی باقی ہے۔ واجب الادا رقم: Rs. ${due.toLocaleString("en-PK")}۔ آخری تاریخ ${urduDate(RENEWAL_DEADLINE)} ہے۔ ادائیگی کے لیے جواب میں "ادائیگی" لکھیں۔ — ${CHAMBER.urdu}`
      : `محترم ${m.rep.name} ${honorific(m, "ur")}، ${m.firmName} (${m.memberNo}) کے ذمے Rs. ${due.toLocaleString("en-PK")} واجب الادا ہیں۔ بروقت ادائیگی سے آپ کی ممبرشپ اور ووٹ کا حق بحال رہے گا۔ ادائیگی کے لیے جواب میں "ادائیگی" لکھیں۔ — ${CHAMBER.urdu}`;
  }
  return purpose === "renewal"
    ? `Dear ${honorific(m, "en")} ${m.rep.name}, the ${MEMBERSHIP_YEAR} membership renewal for ${m.firmName} (${m.memberNo}) is pending. Amount due: Rs. ${due.toLocaleString("en-PK")}. Last date: ${date(RENEWAL_DEADLINE)}. Reply "PAY" to get a payment link. — ${CHAMBER.short}`
    : `Dear ${honorific(m, "en")} ${m.rep.name}, Rs. ${due.toLocaleString("en-PK")} is outstanding for ${m.firmName} (${m.memberNo}). Clearing it restores good standing and voting rights. Reply "PAY" to get a payment link. — ${CHAMBER.short}`;
}

// ---------- tool definitions ----------

export const TOOLS: Anthropic.Beta.BetaTool[] = [
  {
    name: "get_today_briefing",
    description:
      "What needs the Secretary General's attention today: pending approvals, renewal progress for the coming year, money collected this month, defaulters, representatives' CNICs expiring within 30 days, and WhatsApp requests in progress. Call this for 'what needs my attention', 'summary', 'aaj kya hai'.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "search_members",
    description: "Find member firms by firm name, membership number, representative name, CNIC, NTN, sector or city. Returns up to 10 matches.",
    input_schema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search text" },
        status: { type: "string", enum: ["Active", "Due for renewal", "Defaulter", "Suspended", "Applied", "Cancelled"] },
      },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "get_member_profile",
    description: "Full record of one member: profile, representative, outstanding dues with open invoices, recent lifetime history, elections and committees.",
    input_schema: { type: "object", properties: { member_id: { type: "string", description: "Member id like M0042, from search_members" } }, required: ["member_id"], additionalProperties: false },
  },
  {
    name: "list_defaulters",
    description: "Members marked Defaulter (previous year's subscription unpaid after the deadline), with the amount each owes. Optional sector / class filter.",
    input_schema: {
      type: "object",
      properties: { sector: { type: "string" }, member_class: { type: "string", enum: ["Corporate", "Associate"] } },
      additionalProperties: false,
    },
  },
  {
    name: "list_pending_renewals",
    description: `Members whose ${MEMBERSHIP_YEAR} renewal invoice is still unpaid (includes defaulters). Optional sector / class filter. Use for renewal reminders.`,
    input_schema: {
      type: "object",
      properties: { sector: { type: "string" }, member_class: { type: "string", enum: ["Corporate", "Associate"] } },
      additionalProperties: false,
    },
  },
  {
    name: "get_collections",
    description: "Money received (posted receipt vouchers) between two dates, with a breakdown by income head. Dates are YYYY-MM-DD, inclusive.",
    input_schema: {
      type: "object",
      properties: { from: { type: "string" }, to: { type: "string" } },
      required: ["from", "to"],
      additionalProperties: false,
    },
  },
  {
    name: "get_service_stats",
    description: "Services requested between two dates (visa letters, Certificates of Origin, attestation, verification letters): counts by status, type, country and channel, and fees.",
    input_schema: {
      type: "object",
      properties: {
        from: { type: "string" },
        to: { type: "string" },
        type: { type: "string", enum: ["Visa recommendation letter", "Certificate of Origin", "Document attestation", "Membership verification letter"] },
      },
      required: ["from", "to"],
      additionalProperties: false,
    },
  },
  {
    name: "list_pending_approvals",
    description: "Items waiting for approval (service requests, new memberships, change requests, fee waivers), newest first.",
    input_schema: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "list_expiring_cnics",
    description: "Authorized representatives whose CNIC has expired or expires within the given number of days.",
    input_schema: { type: "object", properties: { within_days: { type: "integer", minimum: 0, maximum: 365 } }, required: ["within_days"], additionalProperties: false },
  },
  {
    name: "get_voter_list_summary",
    description:
      "Rule-based voter list for the next election (preview on today's records): eligible voters by class, and every excluded firm with its reasons (dues not paid, suspended, cancelled, application pending, under minimum membership period, representative CNIC expired). Optional member_class filter.",
    input_schema: { type: "object", properties: { member_class: { type: "string", enum: ["Corporate", "Associate"] } }, additionalProperties: false },
  },
  {
    name: "propose_whatsapp_reminders",
    description:
      "Prepare WhatsApp reminders to a list of members. Does NOT send: the user sees the exact messages and a Confirm button. The message text is generated from the records (amounts, deadline) in the chosen language. purpose 'renewal' = coming-year renewal pending; 'dues' = all outstanding dues.",
    input_schema: {
      type: "object",
      properties: {
        member_ids: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 200 },
        language: { type: "string", enum: ["ur", "en"] },
        purpose: { type: "string", enum: ["renewal", "dues"] },
      },
      required: ["member_ids", "language", "purpose"],
      additionalProperties: false,
    },
  },
  {
    name: "propose_issue_document",
    description: "Prepare approval and issue of a service request that is Under review (e.g. a visa letter). Does NOT issue: the user confirms on a card.",
    input_schema: { type: "object", properties: { request_id: { type: "string" } }, required: ["request_id"], additionalProperties: false },
  },
  {
    name: "propose_record_payment",
    description: "Prepare recording a payment received against an open invoice; the receipt voucher posts automatically after the user confirms.",
    input_schema: {
      type: "object",
      properties: { invoice_id: { type: "string" }, mode: { type: "string", enum: ["1Link", "Cash", "Cheque", "Bank deposit"] } },
      required: ["invoice_id", "mode"],
      additionalProperties: false,
    },
  },
];

// ---------- execution ----------

const memberRow = (m: Member, value?: string, tone?: CardRow["tone"]): CardRow => ({
  label: m.firmName,
  sub: `${m.memberNo} · ${m.sector} · ${m.city}`,
  value,
  href: `/members/${m.id}`,
  tone,
});

type In = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);

function sectorArg(db: Db, v: unknown) {
  const s = str(v);
  if (!s) return { ok: true as const, value: undefined };
  const hit = sectors(db).find((x) => x.toLowerCase() === s.toLowerCase());
  return hit ? { ok: true as const, value: hit } : { ok: false as const, error: `Unknown sector "${s}". Known sectors: ${sectors(db).join(", ")}` };
}

let proposalSeq = 0;

export function runTool(db: Db, name: string, input: In): ToolOutput {
  switch (name) {
    case "get_today_briefing": {
      const b = todayBriefing(db);
      const due = b.defaulters.reduce((s, d) => s + d.due, 0);
      return {
        result: {
          today: b.today,
          pending_approvals: b.approvals.map((a) => ({ id: a.id, kind: a.kind, title: a.title, level: a.level, submitted: a.submittedAt.slice(0, 10), amount: a.amount ?? null, request_id: a.kind === "Service request" ? a.refId : null })),
          renewals: { year: b.renewal.year, renewed: b.renewal.renewed, of_firms: b.renewal.firms, pct: b.renewal.pct, pending: b.renewal.pending, days_left: b.renewal.daysLeft, deadline: b.renewal.deadline },
          collected_this_month: { total: b.collectedThisMonth.total, receipts: b.collectedThisMonth.count },
          defaulters: { count: b.defaulters.length, total_due: due },
          cnics_expired_or_expiring_30d: b.cnicsExpiring.map((c) => ({ firm: c.member.firmName, member_id: c.member.id, days_until_expiry: c.days, already_expired: c.days < 0 })),
          whatsapp_requests_in_progress: b.waitingOnWhatsApp.map((s) => ({ request_id: s.id, request_no: s.requestNo, type: s.type, status: s.status })),
        },
        card: {
          kind: "stats",
          title: `Today · ${date(b.today)}`,
          items: [
            { label: "Waiting for approval", value: String(b.approvals.length), href: "/approvals" },
            { label: `Renewals ${b.renewal.year}`, value: `${b.renewal.pct}% · ${b.renewal.daysLeft} days left`, href: "/members?status=Due%20for%20renewal" },
            { label: "Collected this month", value: rs(b.collectedThisMonth.total), href: "/accounts" },
            { label: "Defaulters", value: `${b.defaulters.length} · ${rs(due)}`, href: "/members?status=Defaulter" },
            { label: "CNICs expired or due ≤ 30 days", value: String(b.cnicsExpiring.length), href: "/" },
          ],
        },
      };
    }

    case "search_members": {
      const q = str(input.query) ?? "";
      const status = str(input.status);
      const all = searchMembers(db, q).filter((m) => !status || m.status === status);
      const hits = all.slice(0, 10);
      return {
        result: { matches: all.length, members: hits.map((m) => ({ member_id: m.id, firm: m.firmName, member_no: m.memberNo, status: m.status, class: m.memberClass, sector: m.sector, city: m.city, representative: m.rep.name })) },
        card: { kind: "list", title: `Members matching “${q}”`, sub: `${all.length} found`, rows: hits.map((m) => memberRow(m, m.status)), more: Math.max(0, all.length - hits.length), href: `/members?q=${encodeURIComponent(q)}` },
      };
    }

    case "get_member_profile": {
      const m = memberById(db, str(input.member_id) ?? "");
      if (!m) return { result: { error: "No member with that id. Use search_members first." }, isError: true };
      const open = openInvoices(db, m.id);
      const roles = memberRoles(db, m.id);
      const history = db.history.filter((h) => h.memberId === m.id);
      return {
        result: {
          member_id: m.id,
          firm: m.firmName,
          member_no: m.memberNo,
          status: m.status,
          class: m.memberClass,
          sector: m.sector,
          city: m.city,
          member_since: m.joinDate,
          valid_until: m.expiryDate,
          representative: { name: m.rep.name, designation: m.rep.designation, gender: m.rep.gender, cnic_expiry: m.rep.cnicExpiry, mobile: m.rep.mobile },
          outstanding: outstandingFor(db, m.id),
          open_invoices: open.map((i) => ({ invoice_id: i.id, invoice_no: i.invoiceNo, head: i.head, ref: i.ref ?? null, due: i.amount - i.paid })),
          history_events_total: history.length,
          recent_history: history.slice(0, 10).map((h) => ({ date: h.date, area: h.area, text: h.text })),
          elections: roles.elections.map((e) => ({ term: e.election.term, post: e.result.post, votes: e.result.votes, outcome: e.result.outcome })),
          committees: roles.committees.map((c) => ({ name: c.committee.name, role: c.chair ? "Convener" : "Member" })),
        },
        card: {
          kind: "stats",
          title: m.firmName,
          sub: `${m.memberNo} · ${m.status} · member since ${date(m.joinDate)}`,
          items: [
            { label: "Outstanding", value: rs(outstandingFor(db, m.id)), href: `/members/${m.id}` },
            { label: "Open invoices", value: String(open.length), href: `/members/${m.id}` },
            { label: "History on record", value: `${history.length} events`, href: `/members/${m.id}` },
            { label: "Offices and committees", value: String(roles.committees.length + roles.elections.filter((e) => e.result.outcome !== "Lost").length), href: `/members/${m.id}` },
          ],
        },
      };
    }

    case "list_defaulters":
    case "list_pending_renewals": {
      const sec = sectorArg(db, input.sector);
      if (!sec.ok) return { result: { error: sec.error }, isError: true };
      const cls = str(input.member_class);
      const rows =
        name === "list_defaulters"
          ? defaulters(db, { sector: sec.value, memberClass: cls }).map((d) => ({ member: d.member, due: d.due }))
          : pendingRenewals(db, { sector: sec.value, memberClass: cls }).map((d) => ({ member: d.member, due: d.due }));
      const total = rows.reduce((s, r) => s + r.due, 0);
      const what = name === "list_defaulters" ? "Defaulters" : `Renewals ${MEMBERSHIP_YEAR} pending`;
      const filt = [sec.value, cls].filter(Boolean).join(", ");
      return {
        result: {
          count: rows.length,
          total_due: total,
          filter: { sector: sec.value ?? null, member_class: cls ?? null },
          members: rows.map((r) => ({ member_id: r.member.id, firm: r.member.firmName, member_no: r.member.memberNo, status: r.member.status, sector: r.member.sector, due: r.due, representative: r.member.rep.name })),
        },
        card: {
          kind: "list",
          title: `${what}${filt ? ` · ${filt}` : ""}`,
          sub: `${rows.length} firms · ${rs(total)}`,
          rows: rows.slice(0, 8).map((r) => memberRow(r.member, rs(r.due), r.member.status === "Defaulter" ? "bad" : "warn")),
          more: Math.max(0, rows.length - 8),
          href: name === "list_defaulters" ? "/members?status=Defaulter" : "/members?status=Due%20for%20renewal",
        },
      };
    }

    case "get_collections": {
      if (!isDate(input.from) || !isDate(input.to)) return { result: { error: "from and to must be YYYY-MM-DD" }, isError: true };
      const c = collections(db, input.from, input.to);
      const heads = incomeByAccount(db, input.from, input.to);
      return {
        result: { from: input.from, to: input.to, total: c.total, receipts: c.count, by_head: heads.map((h) => ({ head: h.name, amount: h.amount })) },
        card: {
          kind: "list",
          title: `Received ${date(input.from)} – ${date(input.to)}`,
          sub: `${rs(c.total)} · ${c.count} receipts`,
          rows: heads.slice(0, 8).map((h) => ({ label: h.name, value: rs(h.amount), href: "/accounts" })),
          href: "/accounts",
        },
      };
    }

    case "get_service_stats": {
      if (!isDate(input.from) || !isDate(input.to)) return { result: { error: "from and to must be YYYY-MM-DD" }, isError: true };
      const type = str(input.type);
      const list = servicesInRange(db, input.from, input.to, type);
      const count = <K extends string>(f: (s: (typeof list)[number]) => K | undefined) =>
        Object.entries(list.reduce<Record<string, number>>((acc, s) => {
          const k = f(s);
          if (k) acc[k] = (acc[k] ?? 0) + 1;
          return acc;
        }, {})).sort((a, b) => b[1] - a[1]);
      const issued = list.filter((s) => s.status === "Issued");
      // the receipts behind the fee total, so the number can be traced
      const receipts = issued.map((r) => ({ r, v: voucherForInvoice(db, r.invoiceId), m: memberById(db, r.memberId) }));
      const countries = count((s) => s.country);
      return {
        result: {
          from: input.from,
          to: input.to,
          type: type ?? "all",
          requests: list.length,
          issued: issued.length,
          fees_from_issued: issued.reduce((s, r) => s + r.fee, 0),
          by_status: Object.fromEntries(count((s) => s.status)),
          by_type: Object.fromEntries(count((s) => s.type)),
          by_country: Object.fromEntries(count((s) => s.country)),
          by_channel: Object.fromEntries(count((s) => s.channel)),
          receipts: receipts.map(({ r, v, m }) => ({ request_no: r.requestNo, firm: m?.firmName, fee: r.fee, voucher_no: v?.voucherNo ?? null })),
        },
        card: {
          kind: "stats",
          title: `${type ?? "All services"} · ${date(input.from)} – ${date(input.to)}`,
          items: [
            { label: "Requests", value: String(list.length), href: "/services" },
            { label: "Issued", value: String(issued.length), href: "/services" },
            { label: "Fees (issued)", value: rs(issued.reduce((s, r) => s + r.fee, 0)), href: "/accounts" },
            ...(countries.length ? [{ label: "Top destinations", value: countries.slice(0, 2).map(([k, v]) => `${k} ${v}`).join(" · ") }] : []),
          ],
          rowsTitle: "Receipts behind the fees",
          rows: receipts.slice(0, 6).map(({ r, v, m }) => ({
            label: v?.voucherNo ?? r.requestNo,
            sub: `${r.requestNo} · ${m?.firmName ?? ""}`,
            value: rs(r.fee),
            href: v ? `/accounts/vouchers/${v.id}` : `/services/${r.id}`,
          })),
          more: Math.max(0, receipts.length - 6),
        },
      };
    }

    case "list_pending_approvals": {
      const list = pendingApprovals(db);
      return {
        result: { count: list.length, items: list.map((a) => ({ approval_id: a.id, kind: a.kind, title: a.title, level: a.level, signed_by: a.signedBy ?? [], submitted: a.submittedAt.slice(0, 10), amount: a.amount ?? null, request_id: a.kind === "Service request" ? a.refId : null })) },
        card: {
          kind: "list",
          title: "Waiting for approval",
          sub: `${list.length} items`,
          rows: list.slice(0, 8).map((a) => ({ label: a.title, sub: `${a.kind} · ${date(a.submittedAt)}${a.level === "Two-officer" ? " · two officers" : ""}`, href: a.kind === "Service request" && a.refId ? `/services/${a.refId}` : "/approvals" })),
          more: Math.max(0, list.length - 8),
          href: "/approvals",
        },
      };
    }

    case "list_expiring_cnics": {
      const days = typeof input.within_days === "number" ? input.within_days : 30;
      const list = expiringCnics(db, days);
      return {
        result: { within_days: days, count: list.length, items: list.map((c) => ({ member_id: c.member.id, firm: c.member.firmName, representative: c.member.rep.name, cnic_expiry: c.member.rep.cnicExpiry, days_from_today: c.days })) },
        card: {
          kind: "list",
          title: `CNICs expiring within ${days} days`,
          sub: `${list.length} representatives`,
          rows: list.slice(0, 8).map((c) => memberRow(c.member, c.days < 0 ? `expired ${-c.days}d ago` : `in ${c.days}d`, c.days < 0 ? "bad" : "warn")),
          more: Math.max(0, list.length - 8),
        },
      };
    }

    case "get_voter_list_summary": {
      const cls = input.member_class === "Corporate" || input.member_class === "Associate" ? input.member_class : undefined;
      const v = voterList(db, NEXT_ELECTION.minMembershipYears);
      const excluded = v.excluded.filter((e) => !cls || e.member.memberClass === cls);
      const eligible = v.eligible.filter((m) => !cls || m.memberClass === cls);
      const counts: Record<string, number> = {};
      for (const e of excluded) for (const r of e.reasons) counts[r] = (counts[r] ?? 0) + 1;
      return {
        result: {
          term: NEXT_ELECTION.term,
          rules: ["membership valid (not a defaulter)", "not suspended or cancelled", `member for at least ${NEXT_ELECTION.minMembershipYears} years`, "representative CNIC valid"],
          as_of: v.cutoff,
          member_class: cls ?? "all",
          eligible: eligible.length,
          eligible_by_class: cls ? undefined : v.byClass,
          excluded: excluded.length,
          excluded_by_reason: counts,
          excluded_firms: excluded.slice(0, 40).map((e) => ({ member_id: e.member.id, firm: e.member.firmName, class: e.member.memberClass, reasons: e.reasons })),
          note: "Preview: the final list is generated on the cutoff date in the election schedule.",
        },
        card: {
          kind: "stats",
          title: `Voter list ${NEXT_ELECTION.term} (preview)`,
          items: [
            { label: "Eligible voters", value: String(eligible.length), href: "/elections" },
            { label: "Excluded by the rules", value: String(excluded.length), href: "/elections" },
            ...Object.entries(counts)
              .sort((a, b) => b[1] - a[1])
              .map(([k, n]) => ({ label: k, value: String(n), href: "/elections" })),
          ],
        },
      };
    }

    case "propose_whatsapp_reminders": {
      const ids = Array.isArray(input.member_ids) ? input.member_ids.filter((x): x is string => typeof x === "string") : [];
      const members = [...new Set(ids)].map((id) => memberById(db, id)).filter((m): m is Member => !!m);
      const unknown = ids.length - members.length;
      if (!members.length) return { result: { error: "None of those member ids exist." }, isError: true };
      const language = input.language === "en" ? "en" : "ur";
      const purpose = input.purpose === "dues" ? "dues" : "renewal";
      const amounts = members.map((m) => (purpose === "renewal" ? (pendingRenewals(db).find((x) => x.member.id === m.id)?.due ?? 0) : outstandingFor(db, m.id)));
      const total = amounts.reduce((s, a) => s + a, 0);
      const preview = reminderText(db, members[0], language, purpose);
      return {
        result: { status: "awaiting_user_confirmation", recipients: members.length, unknown_ids_ignored: unknown, total_due: total, sample_message: preview, note: "Nothing has been sent. The user must press Confirm on the card." },
        card: {
          kind: "proposal",
          id: `P${++proposalSeq}-${Date.now()}`,
          title: `Send ${members.length} WhatsApp reminder${members.length > 1 ? "s" : ""} in ${language === "ur" ? "Urdu" : "English"}`,
          summary: `${purpose === "renewal" ? `Renewal ${MEMBERSHIP_YEAR}` : "Outstanding dues"} · ${rs(total)} due in total · each message uses that firm's own amount`,
          preview,
          previewRtl: language === "ur",
          recipients: members.slice(0, 6).map((m, k) => memberRow(m, rs(amounts[k]))),
          action: { type: "reminders", memberIds: members.map((m) => m.id), language, purpose },
          confirmLabel: `Send ${members.length} messages`,
        },
      };
    }

    case "propose_issue_document": {
      const r = db.services.find((s) => s.id === str(input.request_id) || s.requestNo === str(input.request_id));
      if (!r) return { result: { error: "No such request. Use list_pending_approvals to get request ids." }, isError: true };
      if (r.status !== "Under review") return { result: { error: `Request ${r.requestNo} is ${r.status}, not Under review.` }, isError: true };
      const m = memberById(db, r.memberId)!;
      return {
        result: { status: "awaiting_user_confirmation", request_no: r.requestNo, type: r.type, firm: m.firmName, country: r.country ?? null, note: "Nothing issued yet. The user must press Confirm, or open the request to review the letter." },
        card: {
          kind: "proposal",
          id: `P${++proposalSeq}-${Date.now()}`,
          title: `Approve and issue ${r.requestNo}`,
          summary: `${r.type}${r.country ? ` for ${r.country}` : ""} · ${m.firmName} · fee ${rs(r.fee)} paid · member ${m.status}`,
          recipients: [{ label: "Review the letter first", sub: "Opens the document preview", href: `/services/${r.id}` }],
          action: { type: "issue", requestId: r.id },
          confirmLabel: "Approve and issue",
        },
      };
    }

    case "propose_record_payment": {
      const inv = db.invoices.find((i) => i.id === str(input.invoice_id) || i.invoiceNo === str(input.invoice_id));
      if (!inv || (inv.status !== "Open" && inv.status !== "Part paid")) return { result: { error: "No open invoice with that id." }, isError: true };
      const m = memberById(db, inv.memberId)!;
      const mode = (["1Link", "Cash", "Cheque", "Bank deposit"] as const).find((x) => x === input.mode) ?? "1Link";
      return {
        result: { status: "awaiting_user_confirmation", invoice_no: inv.invoiceNo, amount: inv.amount - inv.paid, firm: m.firmName, note: "Nothing posted yet." },
        card: {
          kind: "proposal",
          id: `P${++proposalSeq}-${Date.now()}`,
          title: `Record ${rs(inv.amount - inv.paid)} from ${m.firmName}`,
          summary: `${inv.head}${inv.ref ? ` (${inv.ref})` : ""} · ${inv.invoiceNo} · by ${mode}. A ${mode === "Cash" ? "CRV" : "BRV"} voucher posts automatically.`,
          action: { type: "payment", invoiceId: inv.id, mode },
          confirmLabel: "Confirm and post",
        },
      };
    }
  }
  return { result: { error: `Unknown tool ${name}` }, isError: true };
}

/** The system prompt. Stable text only (no clock), so it caches. */
export function systemPrompt(db: Db) {
  return `You are AI Munshi, the assistant inside ${CHAMBER.name} (${CHAMBER.short})'s ERP, built by Accountio AI. You are talking to the Secretary General, Tariq Mehmood.

Today is ${db.today}. The membership year is January–December; renewals for ${MEMBERSHIP_YEAR} close on ${RENEWAL_DEADLINE}. The fiscal year starts 1 July. Currency is Pakistani rupees, written "Rs. 1,250,000".
Sectors on the register: ${sectors(db).join(", ")}.

Rules:
- Every number, name and date you state must come from a tool result in this conversation. Never estimate or invent one. If the tools cannot answer, say so plainly.
- The screen shows a card next to your answer with the records and links, so keep your reply short: two to five sentences or a few bullets with the key figures. Do not repeat every row of a list.
- Reply in the user's language. If they write in Urdu script, answer in Urdu; Roman Urdu gets Roman Urdu; English gets English.
- You cannot change records yourself. To send reminders, issue a document or record a payment, call the matching propose_ tool; then tell the user to check the card and press Confirm. Never say something was sent, issued or posted unless a later message confirms it.
- If a request is ambiguous (for example which member), search first, and ask only if several records match.
- When the user asks to remind members about renewal, use list_pending_renewals (it includes defaulters) unless they say defaulters only.`;
}
