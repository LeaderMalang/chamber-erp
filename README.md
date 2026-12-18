# AI Munshi x ERP: Chamber demo

A demo of Accountio AI's **AI Munshi x ERP** running the work of a Pakistani Chamber of Commerce: membership, services, accounts, WhatsApp, elections, committees and the diary. All data is invented ("Al-Mizan Chamber of Commerce & Industry"). It is built separately from any live product.

The 5-minute presenter script is in [`../DEMO-SCRIPT.md`](../DEMO-SCRIPT.md).

## Run it

Needs Node.js 22 or later.

```bash
npm install
npm run build && npm start     # http://localhost:3000
# or, while editing: npm run dev
```

## Deploy (Vercel)

```bash
vercel login
vercel            # preview link
vercel --prod     # live link
```

No build settings are needed; it is a standard Next.js app.

### Environment variables

| Variable | Needed? | What it does |
|---|---|---|
| `ANTHROPIC_API_KEY` | For live AI | Lets AI Munshi answer with Claude (`claude-opus-5-5`). Without it, AI Munshi runs in **offline mode**: scripted answers over the same records and the same cards. |
| `MUNSHI_ACCESS_CODE` | Recommended on a public link | If set, live AI only works for visitors who open the link with `?code=<value>` once (the browser remembers it). Everyone else gets offline mode. |

Also set a **monthly spend limit** on the API key in the Claude Console. The route caps each answer at 4,000 tokens and allows 60 questions per visitor every 10 minutes. That limit counts per server instance, so it only slows abuse down; the spend limit is the real ceiling.

For local live AI, `ant auth login` works instead of a key.

## How it works

- **One data store, in the browser.** `src/lib/data/seed.ts` builds about 150 member firms, a year of invoices and vouchers, services, two past elections, committees and the diary. Every run builds the same data. The store (`src/lib/store.tsx`) keeps it in `localStorage`, so **every visitor gets their own copy**, and **Reset demo** restores the starting data. If you change the seed's shape, change the storage key in `store.tsx`.
- **One source for every number.** Screens and AI Munshi read through `src/lib/data/queries.ts` and change data only through `src/lib/data/actions.ts`. A payment taken on WhatsApp, at the counter or from AI Munshi posts the same voucher.
- **AI Munshi** (`src/components/munshi-panel.tsx`, `src/lib/munshi/`):
  - The browser runs the agent loop, and its 13 tools run on the browser's data.
  - `src/app/api/munshi/route.ts` holds the API key and makes one Claude call per step. The system prompt and tools are fixed on the server, and it rejects any conversation that isn't one of AI Munshi's own.
  - Tools that change something (reminders, issuing a letter, recording a payment) only **propose**; the user confirms on a card.
  - `offline.ts` answers the demo questions without the API, through the same tools.
- **WhatsApp** is a simulator (`src/app/(erp)/whatsapp`, `src/lib/whatsapp/bot.ts`). In production the same flow would run on the WhatsApp Business API.
- **QR verification:** `/verify?c=CODE` is the public page anyone can open from a letter's QR code.

## Screens

| Route | What it shows |
|---|---|
| `/` | Secretary General's dashboard |
| `/members`, `/members/[id]` | Member register, Member 360 with lifetime history and status changes |
| `/services`, `/services/[id]` | Visa letters and Certificates of Origin: checks, approval, issue, print |
| `/approvals` | Approval inbox: two-officer and President-level |
| `/accounts`, `/accounts/vouchers/[id]` | Vouchers, income and trial balance |
| `/whatsapp` | WhatsApp desk and member chat simulator |
| `/elections` | Rule-based voter list, results archive, schedule |
| `/committees` | Standing and departmental committees |
| `/diary` | Inward and outward diary with automatic numbers |
| `/modules` | Map of all 35 modules, the 15 technical requirements, audit trail |
| `/verify` | Public QR verification |

## Test guide

A built-in step-by-step test wizard (bottom-left button). The tracks are Set up, Start fresh, the five demo moments and Extras. Steps tick themselves from the demo data, the pages visited and the questions asked to AI Munshi; the rest are ticked by hand.

- Steps and checks: `src/lib/guide/scenarios.ts`. Signals and saved progress: `src/lib/guide/signals.ts` (localStorage `amcci-guide-v1`, separate from the demo data). UI: `src/components/guide-wizard.tsx`.
- `GET /api/munshi/status` returns `{apiKey, accessCodeRequired}` for the setup checks. It spends no tokens and returns no secrets.
- `?guide=0` hides it (for client demos) and `?guide=1` shows it again.

## Known limits

- **Urdu text** (WhatsApp replies, reminders, AI Munshi's offline answers) has **not yet been reviewed by a native speaker**.
- **Invented names:** firm and person names are invented combinations of common words and names, so one could match a real firm by chance. Check before showing it publicly.
- **Data is per browser:** what one viewer does is not seen by another. This suits a demo, not a shared system.
- **Reset demo** is hidden on phone-width screens; present from a laptop.
- **Not in this demo:** real login and user roles, a server database, the WhatsApp Business API, SMS and email, biometric voting, OCR, HR, payroll, procurement and inventory. The module map shows each one's roadmap phase.
