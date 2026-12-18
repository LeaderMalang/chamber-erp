// The Chamber's WhatsApp assistant, as members see it. Scripted and deterministic so it
// behaves the same on stage every time; it calls the same actions as the ERP screens.
// Urdu wording: pending review by a native speaker.

import { CHAMBER, FEES, MEMBERSHIP_YEAR } from "../data/config";
import { createServiceRequest, payServiceRequest, recordPayment, waSend, waThreadFor } from "../data/actions";
import { addDaysIso } from "./dates";
import { memberById, openInvoices, outstandingFor } from "../data/queries";
import type { Db, Member } from "../data/types";
import { date } from "../format";

const COUNTRIES: [string, RegExp][] = [
  ["Germany", /germany|جرمنی/i],
  ["China", /china|چین/i],
  ["UAE", /uae|dubai|emirates|دبئی|امارات/i],
  ["Turkey", /turkey|turkiye|ترکی/i],
  ["UK", /\buk\b|england|britain|london|برطانیہ|انگلینڈ/i],
  ["USA", /usa|america|امریکہ/i],
  ["Italy", /italy|اٹلی/i],
  ["Spain", /spain|اسپین|سپین/i],
  ["Saudi Arabia", /saudi|سعودی/i],
  ["Netherlands", /netherlands|holland|نیدرلینڈ|ہالینڈ/i],
  ["France", /france|فرانس/i],
];
const COUNTRY_UR: Record<string, string> = {
  Germany: "جرمنی", China: "چین", UAE: "متحدہ عرب امارات", Turkey: "ترکی", UK: "برطانیہ", USA: "امریکہ",
  Italy: "اٹلی", Spain: "اسپین", "Saudi Arabia": "سعودی عرب", Netherlands: "نیدرلینڈز", France: "فرانس",
};

const isUrdu = (t: string) => /[؀-ۿ]/.test(t);
const rsN = (n: number) => `Rs. ${n.toLocaleString("en-PK")}`;
const sahib = (m: Member) => (m.rep.gender === "Female" ? "صاحبہ" : "صاحب");
const goodStanding = (m: Member) => m.status === "Active" || m.status === "Due for renewal";
const maskPassport = (p: string) => p.slice(0, 2) + "•••" + p.slice(-3);

/** Handle one message from a member; replies are appended to the thread. */
export function memberSays(db: Db, memberId: string, text: string) {
  const m = memberById(db, memberId)!;
  const th = waThreadFor(db, memberId);
  waSend(db, memberId, { from: "member", text });
  const ur = isUrdu(text);
  const say = (urdu: string, english: string, attachment?: Parameters<typeof waSend>[2]["attachment"]) =>
    waSend(db, memberId, { text: ur ? urdu : english, via: "AI Munshi", attachment });

  const country = COUNTRIES.find(([, re]) => re.test(text))?.[0];
  const wantsVisa = /visa|ویزا/i.test(text) || (th.awaiting === "country" && !!country);
  const wantsPay = /\bpay\b|payment|ادائیگی|ادا کر/i.test(text);
  const wantsDues = /dues|due|balance|واجب|بقایا|کتنے پیسے|فیس/i.test(text);
  const wantsStatus = /status|kya bana|کیا بنا|کہاں تک|درخواست کی صورت/i.test(text);

  if (wantsVisa) {
    if (m.status === "Applied")
      return say(
        `${m.rep.name} ${sahib(m)}، ${m.firmName} کی ممبرشپ کی درخواست ابھی زیرِ غور ہے۔ منظوری کے بعد ویزا لیٹر کی سہولت دستیاب ہو گی۔`,
        `${m.rep.name}, ${m.firmName}'s membership application is still under review. Visa letters are available once it is approved.`,
      );
    if (m.status === "Suspended" || m.status === "Cancelled")
      return say(
        `معذرت ${m.rep.name} ${sahib(m)}، ${m.firmName} کی ممبرشپ اس وقت "${m.status}" ہے، اس لیے یہ سہولت دستیاب نہیں۔ مزید معلومات کے لیے چیمبر کے دفتر سے رابطہ کریں۔`,
        `Sorry ${m.rep.name}, ${m.firmName}'s membership is "${m.status}", so this service is not available. Please contact the Chamber office.`,
      );
    if (!goodStanding(m)) {
      const due = outstandingFor(db, m.id);
      return say(
        `معذرت ${m.rep.name} ${sahib(m)}، ${m.firmName} کی ممبرشپ اس وقت "${m.status}" ہے۔ ویزا لیٹر کے لیے پہلے ${rsN(due)} کی ادائیگی ضروری ہے۔ ادائیگی کے لیے "ادائیگی" لکھیں۔`,
        `Sorry ${m.rep.name}, ${m.firmName}'s membership is "${m.status}". Please clear ${rsN(due)} first; reply PAY for a payment link.`,
      );
    }
    if (!country) {
      th.awaiting = "country";
      return say("ضرور۔ آپ کس ملک کا سفر کر رہے ہیں؟", "Sure. Which country are you travelling to?");
    }
    th.awaiting = undefined;
    const passport = { name: m.rep.name, designation: m.rep.designation, passportNo: `CK${m.rep.cnic.replace(/\D/g, "").slice(-7)}`, passportExpiry: addDaysIso(db.today, 1400) };
    const from = addDaysIso(db.today, 24);
    const to = addDaysIso(db.today, 33);
    const r = createServiceRequest(db, {
      memberId: m.id,
      type: "Visa recommendation letter",
      channel: "WhatsApp",
      country,
      purpose: "Business visit",
      travelDates: `${from} to ${to}`,
      travellers: [passport],
    });
    const inv = db.invoices.find((i) => i.id === r.invoiceId)!;
    return say(
      `${m.rep.name} ${sahib(m)}، ${m.firmName} (${m.memberNo}) کی ممبرشپ فعال ہے۔ ${COUNTRY_UR[country] ?? country} کے لیے ویزا سفارشی خط کی درخواست ${r.requestNo} درج ہو گئی ہے۔\nمسافر: ${m.rep.name}، پاسپورٹ ${maskPassport(passport.passportNo)} (فائل پر موجود)\nسفر: ${date(from)} تا ${date(to)}\nفیس: ${rsN(r.fee)}۔ ادائیگی کے لیے نیچے بٹن دبائیں۔`,
      `${m.firmName} (${m.memberNo}) is in good standing. Visa letter request ${r.requestNo} for ${country} is registered.\nTraveller: ${m.rep.name}, passport ${maskPassport(passport.passportNo)} (on file)\nTravel: ${date(from)} to ${date(to)}\nFee: ${rsN(r.fee)}. Tap below to pay.`,
      { kind: "payment", label: `Pay ${rsN(r.fee)} · ${inv.invoiceNo}`, refId: inv.id },
    );
  }

  if (wantsPay) return pay(db, m.id, ur);

  if (wantsStatus) {
    const r = db.services.find((s) => s.memberId === m.id);
    if (!r) return say("آپ کی کوئی درخواست زیرِ کار نہیں۔", "You have no requests in progress.");
    const ST: Record<string, string> = { "Payment pending": "ادائیگی کی منتظر", "Under review": "سیکرٹری جنرل کی منظوری کی منتظر", Issued: "جاری ہو چکی", Rejected: "واپس کر دی گئی" };
    return say(`درخواست ${r.requestNo} (${r.type}): ${ST[r.status] ?? r.status}۔`, `Request ${r.requestNo} (${r.type}): ${r.status}.`);
  }

  if (wantsDues) {
    const open = openInvoices(db, m.id);
    const due = outstandingFor(db, m.id);
    if (!due) return say(`${m.firmName} کے ذمے کوئی رقم واجب الادا نہیں۔ شکریہ!`, `Nothing is due for ${m.firmName}. Thank you!`);
    const lines = open.map((i) => `• ${i.head}${i.ref ? ` (${i.ref})` : ""}: ${rsN(i.amount - i.paid)}`).join("\n");
    return say(`${m.firmName} کے ذمے کل ${rsN(due)} واجب الادا ہیں:\n${lines}\nادائیگی کے لیے "ادائیگی" لکھیں۔`, `${m.firmName} owes ${rsN(due)}:\n${lines}\nReply PAY to pay now.`);
  }

  return say(
    `السلام علیکم ${m.rep.name} ${sahib(m)}۔ میں ${CHAMBER.urdu} کا ڈیجیٹل منشی ہوں۔ آپ لکھ سکتے ہیں:\n• "جرمنی کے لیے ویزا لیٹر"\n• "میرے واجبات"\n• "میری درخواست کا کیا بنا"`,
    `Assalam o Alaikum ${m.rep.name}. I'm ${CHAMBER.short}'s digital Munshi. You can say:\n• "Visa letter for Germany"\n• "My dues"\n• "Status of my request"`,
  );
}

/** Member taps a payment link (or writes "pay"): pays the oldest open item, posts the voucher automatically. */
export function pay(db: Db, memberId: string, ur = true, invoiceId?: string) {
  const m = memberById(db, memberId)!;
  const open = openInvoices(db, m.id);
  const inv = invoiceId ? open.find((i) => i.id === invoiceId) : open.find((i) => db.services.some((s) => s.invoiceId === i.id)) ?? open[0];
  const say = (urdu: string, english: string) => waSend(db, memberId, { text: ur ? urdu : english, via: "AI Munshi" });
  if (!inv) return say("کوئی ادائیگی باقی نہیں۔", "Nothing to pay.");
  const svc = db.services.find((s) => s.invoiceId === inv.id && s.status === "Payment pending");
  if (svc) {
    const v = payServiceRequest(db, svc.id, "JazzCash");
    return say(
      `${rsN(inv.amount)} کی ادائیگی JazzCash سے موصول ہو گئی (رسید ${v.voucherNo})۔ آپ کی درخواست ${svc.requestNo} سیکرٹری جنرل کی منظوری کے لیے بھیج دی گئی ہے۔ منظوری کے بعد خط یہیں موصول ہو جائے گا۔`,
      `Received ${rsN(inv.amount)} via JazzCash (receipt ${v.voucherNo}). Request ${svc.requestNo} is with the Secretary General; the letter will arrive here once approved.`,
    );
  }
  const v = recordPayment(db, inv.id, "JazzCash", "Gateway (auto)");
  const renewed = inv.head === "Annual subscription" && inv.ref === `Membership year ${MEMBERSHIP_YEAR}`;
  const left = outstandingFor(db, m.id);
  return say(
    `${rsN(inv.amount)} کی ادائیگی موصول ہو گئی (رسید ${v.voucherNo})۔${renewed ? ` آپ کی ممبرشپ ${MEMBERSHIP_YEAR} کے لیے تجدید ہو گئی ہے۔ شکریہ!` : ""}${left > 0 ? ` ابھی ${rsN(left)} باقی ہیں؛ اگلی ادائیگی کے لیے "ادائیگی" لکھیں۔` : ""}`,
    `Received ${rsN(inv.amount)} (receipt ${v.voucherNo}).${renewed ? ` Your membership is renewed for ${MEMBERSHIP_YEAR}. Thank you!` : ""}${left > 0 ? ` ${rsN(left)} is still due; reply PAY for the next payment.` : ""}`,
  );
}

export const QUICK_REPLIES = ["مجھے جرمنی کے لیے ویزا لیٹر چاہیے", "میرے واجبات کتنے ہیں؟", "میری درخواست کا کیا بنا؟", "Visa letter for China"];
export const VISA_FEE = FEES.visaLetter;
