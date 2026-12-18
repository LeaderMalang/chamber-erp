// The test guide: tracks of steps a tester follows, each with an optional auto-check that reads
// the demo data or what the guide has seen (pages, AI Munshi questions). Steps without a check
// are ticked by hand. Numbers quoted here are what the demo shows after "Reset demo".

import { buildSeed } from "@/lib/data/seed";
import type { Db } from "@/lib/data/types";
import type { GuideState } from "./signals";

export interface ServerStatus {
  apiKey: boolean;
  accessCodeRequired: boolean;
}

export interface CheckCtx {
  db: Db;
  g: GuideState;
  status: ServerStatus | null;
  host: string;
  hasCode: boolean;
}

export interface Step {
  id: string;
  title: string;
  detail?: string;
  /** a command or value to copy */
  code?: string;
  href?: string;
  /** an AI Munshi question to send with one click */
  ask?: string;
  action?: "reset";
  optional?: boolean;
  check?: (c: CheckCtx) => boolean;
}

export interface Track {
  id: string;
  title: string;
  blurb: string;
  steps: Step[];
}

// --- what the untouched seed looks like, so checks can tell what the tester created ---
let seedIds: { services: Set<string>; audit: Set<string>; servicesLen: number; auditLen: number } | null = null;
function seed() {
  if (!seedIds) {
    const s = buildSeed();
    seedIds = { services: new Set(s.services.map((x) => x.id)), audit: new Set(s.audit.map((x) => x.id)), servicesLen: s.services.length, auditLen: s.audit.length };
  }
  return seedIds;
}
const newAudit = (db: Db) => db.audit.filter((a) => !seed().audit.has(a.id));
const didAction = (db: Db, re: RegExp) => newAudit(db).some((a) => re.test(a.action));
const germanyRequest = (db: Db) =>
  db.services.find((s) => !seed().services.has(s.id) && s.channel === "WhatsApp" && s.type === "Visa recommendation letter" && s.country === "Germany");
const visited = (g: GuideState, test: (p: string) => boolean) => g.paths.some(test);
const usedTool = (g: GuideState, name: string) => g.tools.includes(name);
const isLocal = (host: string) => !host || host === "localhost" || host.startsWith("127.") || host === "0.0.0.0" || host.endsWith(".local");

export const TRACKS: Track[] = [
  {
    id: "setup",
    title: "Set up",
    blurb: "Run the demo, connect live AI and put it online.",
    steps: [
      {
        id: "setup-run",
        title: "Run the app",
        detail: "From the web folder, build and start it, then open http://localhost:3000. You are looking at it, so this step ticks itself.",
        code: "npm install && npm run build && npm start",
        check: () => true,
      },
      {
        id: "setup-key",
        title: "Add the AI key on the server",
        detail: "Put the key in web/.env.local (or run `ant auth login` on this computer), then restart the app. Without a key AI Munshi still works in Offline mode with the same numbers.",
        code: "ANTHROPIC_API_KEY=sk-ant-…",
        check: (c) => !!c.status?.apiKey || c.g.live,
      },
      {
        id: "setup-live",
        title: "Get a live AI answer",
        detail: "Ask AI Munshi anything. The panel must not say “Offline mode”.",
        ask: "What needs my attention today?",
        check: (c) => c.g.live,
      },
      {
        id: "setup-spend",
        title: "Set a spend limit on the key",
        detail: "In the Claude Console, set a monthly limit for the key so a shared link can never run up a bill.",
        optional: true,
      },
      {
        id: "setup-code",
        title: "Protect the public link with an access code",
        detail: "Set MUNSHI_ACCESS_CODE on the server and share the link with ?code=YOUR_CODE at the end. The browser remembers the code after the first visit.",
        code: "MUNSHI_ACCESS_CODE=choose-a-code",
        optional: true,
        check: (c) => !!c.status?.accessCodeRequired && c.hasCode,
      },
      {
        id: "setup-deploy",
        title: "Deploy and open the online link",
        detail: "From the web folder run `vercel login`, then `vercel --prod`. Add the same environment variables in the Vercel project, then open the deployed link. QR scanning only works there.",
        code: "vercel --prod",
        check: (c) => !isLocal(c.host),
      },
      {
        id: "setup-phone",
        title: "Open the link on a phone",
        detail: "Every screen works at phone width. This ticks when the demo is opened on a narrow screen.",
        check: (c) => c.g.narrow,
      },
    ],
  },
  {
    id: "fresh",
    title: "Start fresh",
    blurb: "Every test run starts from the same data.",
    steps: [
      {
        id: "fresh-reset",
        title: "Reset the demo",
        detail: "Restores the starting data. Do this before every run and before every client demo.",
        action: "reset",
        check: (c) => newAudit(c.db).length === 0 && c.db.services.length === seed().servicesLen,
      },
      {
        id: "fresh-today",
        title: "Check who and when you are",
        detail: "The demo's today is 17 Dec 2026 and you are Tariq Mehmood, Secretary General (top right). Every name is invented.",
      },
    ],
  },
  {
    id: "m1",
    title: "Moment 1 · Morning briefing",
    blurb: "One question, the whole day's picture.",
    steps: [
      {
        id: "m1-ask",
        title: "Ask for today's briefing",
        ask: "What needs my attention today?",
        check: (c) => usedTool(c.g, "get_today_briefing"),
      },
      {
        id: "m1-numbers",
        title: "Check the numbers on the card",
        detail: "10 waiting for approval · renewals 52% (74 of 142), 14 days left · Rs. 657,000 collected this month · 17 defaulters owing Rs. 781,000 · 11 CNICs expired or due.",
      },
      {
        id: "m1-approvals",
        title: "Open the approval inbox",
        detail: "Click “Waiting for approval” on the card, or use the link.",
        href: "/approvals",
        check: (c) => visited(c.g, (p) => p === "/approvals"),
      },
    ],
  },
  {
    id: "m2",
    title: "Moment 2 · Visa letter on WhatsApp",
    blurb: "A member asks in Urdu and gets a verified letter.",
    steps: [
      { id: "m2-open", title: "Open the WhatsApp Desk", detail: "The open chat is Bilal Aslam of Indigo Bay Sports.", href: "/whatsapp", check: (c) => visited(c.g, (p) => p === "/whatsapp") },
      {
        id: "m2-ask",
        title: "Tap the Urdu quick reply for a Germany visa letter",
        detail: "The quick reply “مجھے جرمنی کے لیے ویزا لیٹر چاہیے” means “I need a visa letter for Germany”. The answer comes in Urdu: request VL/2026/0100, fee Rs. 5,000.",
        check: (c) => !!germanyRequest(c.db),
      },
      {
        id: "m2-pay",
        title: "Press “Pay Rs. 5,000” in the chat",
        detail: "The receipt voucher posts itself and the request moves to Under review.",
        check: (c) => ["Under review", "Approved", "Issued"].includes(germanyRequest(c.db)?.status ?? ""),
      },
      {
        id: "m2-issue",
        title: "Press “Approve and issue” under Behind the scenes",
        detail: "The letter PDF arrives in the chat.",
        check: (c) => germanyRequest(c.db)?.status === "Issued",
      },
      {
        id: "m2-verify",
        title: "Open the letter and check its QR code",
        detail: "Click the letter in the chat, then scan its QR code (deployed link only) or click it. The page says “Genuine document”.",
        check: (c) => visited(c.g, (p) => p.startsWith("/verify")),
      },
    ],
  },
  {
    id: "m3",
    title: "Moment 3 · Money posts itself",
    blurb: "The fee from moment 2 is already in the accounts.",
    steps: [
      { id: "m3-ask", title: "Ask what visa letters earned", ask: "How much did visa letters earn this month?", check: (c) => usedTool(c.g, "get_service_stats") },
      { id: "m3-numbers", title: "Check the card", detail: "7 requests, 4 issued, Rs. 20,000, with four receipt vouchers listed. The first is BRV-2026-0173, the payment from moment 2. (Before moment 2: 6 / 3 / Rs. 15,000.)" },
      {
        id: "m3-voucher",
        title: "Open the receipt voucher",
        detail: "Click BRV-2026-0173: Dr Bank, Cr Visa letter income, balanced, posted automatically.",
        check: (c) => visited(c.g, (p) => p.startsWith("/accounts/vouchers/")),
      },
    ],
  },
  {
    id: "m4",
    title: "Moment 4 · Renewal reminders",
    blurb: "AI drafts, a person decides.",
    steps: [
      {
        id: "m4-ask",
        title: "Ask for Urdu renewal reminders to textile members",
        detail: "The card lists 7 firms, Rs. 174,000 in total, with a preview of each message. Nothing is sent yet.",
        ask: "Send renewal reminders in Urdu to textile members",
        check: (c) => usedTool(c.g, "propose_whatsapp_reminders"),
      },
      { id: "m4-send", title: "Press “Send 7 messages”", check: (c) => didAction(c.db, /^Sent WhatsApp reminders$/) },
      { id: "m4-desk", title: "See the 7 reminders at the top of the WhatsApp Desk", href: "/whatsapp" },
    ],
  },
  {
    id: "m5",
    title: "Moment 5 · Nothing is lost",
    blurb: "Lifetime history, no delete, two-officer rules.",
    steps: [
      {
        id: "m5-member",
        title: "Open Indigo Bay Sports (Member 360)",
        detail: "Members → search “Indigo Bay” → open it.",
        href: "/members",
        check: (c) => visited(c.g, (p) => /^\/members\/[^/]+/.test(p)),
      },
      { id: "m5-history", title: "Open the Lifetime history tab", detail: "Today's visa letter and its receipt are already there." },
      { id: "m5-status", title: "Press “Change status…”, read the rules, then Cancel", detail: "There is no Delete button anywhere. Suspension goes to the President; cancellation needs two officers." },
      {
        id: "m5-sign",
        title: "Sign a two-officer item in Approvals",
        detail: "It shows “1 of 2”. Signing again as the same officer is refused.",
        href: "/approvals",
        check: (c) => didAction(c.db, /^Signed \(two-officer\)$/),
      },
    ],
  },
  {
    id: "extra",
    title: "Extras · If they ask for more",
    blurb: "Elections, committees, diary, modules, Urdu, phone.",
    steps: [
      { id: "x-elections", title: "Elections: the voter list", detail: "99 eligible (64 Corporate, 35 Associate), 49 excluded, each with its reason.", href: "/elections", check: (c) => visited(c.g, (p) => p === "/elections") },
      { id: "x-voters", title: "Ask who is excluded and why", ask: "Who is excluded from the voter list and why?", check: (c) => usedTool(c.g, "get_voter_list_summary") },
      { id: "x-committees", title: "Committees", detail: "Members not in good standing are flagged.", href: "/committees", check: (c) => visited(c.g, (p) => p === "/committees") },
      { id: "x-diary", title: "Add a diary entry", detail: "Diary & Letters → New diary entry. It gets an automatic number.", href: "/diary", check: (c) => didAction(c.db, /^Diary entry/) },
      { id: "x-modules", title: "All 35 modules", detail: "11 working, 8 partly shown, 16 on the roadmap, plus the audit trail.", href: "/modules", check: (c) => visited(c.g, (p) => p === "/modules") },
      { id: "x-urdu", title: "Ask a question in Urdu", ask: "کتنے ممبران نادہندہ ہیں؟", check: (c) => c.g.asked.some((t) => /[\u0600-\u06FF]/.test(t)) },
      { id: "x-phone", title: "Try it at phone width", detail: "Open the link on a phone, or narrow the browser window below 640 px.", check: (c) => c.g.narrow },
    ],
  },
];

export const ALL_STEPS = TRACKS.flatMap((t) => t.steps);
