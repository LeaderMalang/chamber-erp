// Offline mode: when the Claude API is unavailable, Munshi answers the common questions
// by calling the SAME tools and filling a template from their results. No number is typed here.

import { MEMBERSHIP_YEAR } from "../data/config";
import { monthRange, sectors } from "../data/queries";
import type { Db } from "../data/types";
import { rs } from "../format";
import { runTool, type ToolOutput } from "./tools";

type Step = { name: string; input: Record<string, unknown>; out: ToolOutput };
const isUrdu = (t: string) => /[؀-ۿ]/.test(t);

export function offlineAnswer(db: Db, text: string): { steps: Step[]; answer: string } {
  const t = text.toLowerCase();
  const ur = isUrdu(text);
  const steps: Step[] = [];
  const call = (name: string, input: Record<string, unknown> = {}) => {
    const out = runTool(db, name, input);
    steps.push({ name, input, out });
    return out.result as Record<string, unknown>;
  };
  const sector = sectors(db).find((s) => t.includes(s.toLowerCase()) || (s === "Textile" && /ٹیکسٹائل|کپڑ/.test(text)));
  const has = (...words: (string | RegExp)[]) => words.some((w) => (typeof w === "string" ? t.includes(w) : w.test(text)));
  const month = monthRange(db.today);

  // reminders (moment 4)
  if (has("remind", "reminder", "yaad", "یاد", "پیغام", "message", "whatsapp")) {
    const defaultersOnly = has("defaulter", "نادہندہ") && !has("renew", "تجدید");
    const list = call(defaultersOnly ? "list_defaulters" : "list_pending_renewals", sector ? { sector } : {}) as { count: number; total_due: number; members: { member_id: string }[] };
    if (!list.count) return { steps, answer: ur ? "اس فہرست میں کوئی ممبر نہیں ملا۔" : "No members match that list." };
    const lang = ur || has("urdu", "اردو") ? "ur" : "en";
    call("propose_whatsapp_reminders", { member_ids: list.members.map((m) => m.member_id), language: lang, purpose: defaultersOnly ? "dues" : "renewal" });
    return {
      steps,
      answer: ur
        ? `${list.count} ممبران${sector ? ` (${sector})` : ""} کی ${defaultersOnly ? "واجب الادا رقم" : `سال ${MEMBERSHIP_YEAR} کی تجدید`} باقی ہے، کل ${rs(list.total_due)}۔ میں نے ہر ممبر کی اپنی رقم کے ساتھ اردو پیغامات تیار کر دیے ہیں۔ نیچے کارڈ دیکھ کر "Send" دبائیں۔`
        : `${list.count} firms${sector ? ` in ${sector}` : ""} have ${defaultersOnly ? "outstanding dues" : `their ${MEMBERSHIP_YEAR} renewal pending`}, ${rs(list.total_due)} in total. I've drafted ${lang === "ur" ? "Urdu" : "English"} WhatsApp messages, each with that firm's own amount. Check the card and press Send.`,
    };
  }

  if (has("voter", "vote", "election", "ووٹ", "انتخاب", "الیکشن")) {
    const v = call("get_voter_list_summary") as { term: string; eligible: number; eligible_by_class: { Corporate: number; Associate: number }; excluded: number; excluded_by_reason: Record<string, number> };
    const reasons = Object.entries(v.excluded_by_reason).sort((a, b) => b[1] - a[1]);
    return {
      steps,
      answer: ur
        ? `الیکشن ${v.term} کی ووٹر لسٹ (آج کے ریکارڈ پر): ${v.eligible} ممبران ووٹ کے اہل ہیں (${v.eligible_by_class.Corporate} کارپوریٹ، ${v.eligible_by_class.Associate} ایسوسی ایٹ)۔ ${v.excluded} فرمیں قواعد کی وجہ سے شامل نہیں، ہر ایک کی وجہ درج ہے۔`
        : `Voter list ${v.term}, previewed on today's records: **${v.eligible} firms are eligible** (${v.eligible_by_class.Corporate} Corporate, ${v.eligible_by_class.Associate} Associate). **${v.excluded} are excluded** by the rules:\n${reasons.map(([r, n]) => `- ${r}: ${n}`).join("\n")}\n\nA firm can have more than one reason. The final list is generated on the cutoff date.`,
    };
  }

  if (has("attention", "today", "aaj", "آج", "توجہ", "summary", "brief")) {
    const b = call("get_today_briefing") as {
      pending_approvals: unknown[];
      renewals: { pct: number; renewed: number; of_firms: number; days_left: number };
      collected_this_month: { total: number; receipts: number };
      defaulters: { count: number; total_due: number };
      cnics_expired_or_expiring_30d: unknown[];
    };
    return {
      steps,
      answer: ur
        ? `آج ${b.pending_approvals.length} معاملات آپ کی منظوری کے منتظر ہیں۔ تجدید ${b.renewals.pct}% مکمل ہے (${b.renewals.of_firms} میں سے ${b.renewals.renewed})، ${b.renewals.days_left} دن باقی ہیں۔ اس ماہ ${rs(b.collected_this_month.total)} وصول ہوئے۔ ${b.defaulters.count} نادہندگان کے ذمے ${rs(b.defaulters.total_due)} ہیں، اور ${b.cnics_expired_or_expiring_30d.length} نمائندوں کے شناختی کارڈ ختم ہو چکے ہیں یا 30 دن میں ختم ہو رہے ہیں۔`
        : `- **${b.pending_approvals.length} items** are waiting for your approval.\n- Renewals for ${MEMBERSHIP_YEAR} are **${b.renewals.pct}%** done (${b.renewals.renewed} of ${b.renewals.of_firms}), with ${b.renewals.days_left} days left.\n- **${rs(b.collected_this_month.total)}** received this month from ${b.collected_this_month.receipts} receipts.\n- **${b.defaulters.count} defaulters** owe ${rs(b.defaulters.total_due)}.\n- ${b.cnics_expired_or_expiring_30d.length} representatives' CNICs have expired or expire within 30 days.`,
    };
  }

  if (has("visa", "ویزا", "certificate", "service", "letters")) {
    const type = has("visa", "ویزا") ? "Visa recommendation letter" : has("certificate of origin") ? "Certificate of Origin" : undefined;
    const r = call("get_service_stats", { from: month.from, to: month.to, ...(type ? { type } : {}) }) as { requests: number; issued: number; fees_from_issued: number };
    return {
      steps,
      answer: ur
        ? `اس ماہ ${r.requests} درخواستیں آئیں، ${r.issued} جاری ہوئیں اور ان کی فیس ${rs(r.fees_from_issued)} بنی۔ ہر فیس کی رسید (واؤچر) کارڈ میں موجود ہے۔`
        : `This month: ${r.requests} ${type ? type.toLowerCase() + " " : ""}requests, ${r.issued} issued, earning **${rs(r.fees_from_issued)}** in fees. Each fee is a posted receipt voucher, listed on the card.`,
    };
  }

  if (has("defaulter", "نادہندہ")) {
    const r = call("list_defaulters", sector ? { sector } : {}) as { count: number; total_due: number };
    return { steps, answer: ur ? `${r.count} نادہندگان کے ذمے کل ${rs(r.total_due)} واجب الادا ہیں۔` : `${r.count} defaulters${sector ? ` in ${sector}` : ""} owe **${rs(r.total_due)}** in total.` };
  }

  if (has("renew", "تجدید")) {
    const r = call("list_pending_renewals", sector ? { sector } : {}) as { count: number; total_due: number };
    return { steps, answer: ur ? `${r.count} ممبران کی تجدید باقی ہے، کل ${rs(r.total_due)}۔` : `${r.count} firms${sector ? ` in ${sector}` : ""} have not renewed for ${MEMBERSHIP_YEAR} yet: **${rs(r.total_due)}** pending.` };
  }

  if (has("collect", "received", "income", "وصول", "آمدن")) {
    const r = call("get_collections", { from: month.from, to: month.to }) as { total: number; receipts: number };
    return { steps, answer: ur ? `اس ماہ ${r.receipts} رسیدوں سے ${rs(r.total)} وصول ہوئے۔` : `**${rs(r.total)}** received this month from ${r.receipts} receipts.` };
  }

  if (has("approval", "approve", "منظوری", "pending")) {
    const r = call("list_pending_approvals") as { count: number };
    return { steps, answer: ur ? `${r.count} معاملات منظوری کے منتظر ہیں۔` : `${r.count} items are waiting for approval. The newest are listed below.` };
  }

  if (has("cnic", "شناختی")) {
    const r = call("list_expiring_cnics", { within_days: 30 }) as { count: number };
    return { steps, answer: ur ? `${r.count} نمائندوں کے شناختی کارڈ 30 دن میں ختم ہو رہے ہیں یا ہو چکے ہیں۔` : `${r.count} representatives' CNICs have expired or expire within 30 days.` };
  }

  // otherwise: treat it as a member lookup
  const q = text.replace(/^(show|find|open|history of|who is|tell me about)\s+/i, "").replace(/[?؟.]+$/, "").trim();
  const s = call("search_members", { query: q }) as { matches: number; members: { member_id: string; firm: string }[] };
  if (s.matches === 1) {
    const p = call("get_member_profile", { member_id: s.members[0].member_id }) as { firm: string; status: string; outstanding: number; history_events_total: number; member_since: string };
    return { steps, answer: `**${p.firm}** (status: ${p.status}) has been a member since ${p.member_since.slice(0, 4)}, with ${p.history_events_total} events on record and ${p.outstanding ? rs(p.outstanding) + " outstanding" : "nothing outstanding"}.` };
  }
  return {
    steps,
    answer: s.matches
      ? `I found ${s.matches} members matching “${q}”. Pick one below.`
      : `I'm in offline mode and can answer: today's briefing, defaulters, renewals, collections, visa letter earnings, approvals, CNIC expiries, the voter list, reminders, or a member by name or number.`,
  };
}
