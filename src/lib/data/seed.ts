// Deterministic mock data. Same seed → same Chamber every time (and on "Reset demo").
// All people and firms are invented.

import { DEMO_TODAY, FEES, MEMBERSHIP_YEAR, RENEWAL_OPENED } from "./config";
import type {
  Account,
  Approval,
  AuditEntry,
  Committee,
  Db,
  DiaryEntry,
  Election,
  ElectionResult,
  Gender,
  HistoryEvent,
  Invoice,
  InvoiceHead,
  Member,
  MemberClass,
  MemberStatus,
  Person,
  ServiceRequest,
  ServiceType,
  Staff,
  Voucher,
  WaThread,
} from "./types";

// ---------- deterministic randomness ----------
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

let rand = mulberry32(2026);
const int = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
const chance = (p: number) => rand() < p;
const pad = (n: number, w: number) => String(n).padStart(w, "0");

// ---------- dates ----------
const DAY = 86400000;

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (dateIso: string, days: number) =>
  iso(new Date(new Date(dateIso + "T00:00:00Z").getTime() + days * DAY));
const daysAgo = (n: number) => addDays(DEMO_TODAY, -n);
const at = (dateIso: string, h = int(9, 17), m = int(0, 59)) =>
  `${dateIso}T${pad(h, 2)}:${pad(m, 2)}:00+05:00`;

// ---------- name pools (invented combinations) ----------
const MALE = [
  "Ahmed", "Usman", "Bilal", "Hamza", "Imran", "Kashif", "Faisal", "Adnan", "Zeeshan", "Arslan",
  "Saad", "Waqas", "Junaid", "Naveed", "Asad", "Shahzad", "Kamran", "Rizwan", "Tahir", "Owais",
  "Haris", "Danish", "Farhan", "Salman", "Yasir", "Nadeem", "Sohail", "Irfan", "Khurram", "Atif",
];
const FEMALE = [
  "Ayesha", "Fatima", "Sana", "Hina", "Amna", "Maryam", "Rabia", "Saba", "Nida", "Zainab",
  "Mehwish", "Sadia", "Iqra", "Komal", "Farah", "Uzma", "Rubina", "Asma",
];
const SURNAMES = [
  "Qureshi", "Malik", "Sheikh", "Butt", "Chaudhry", "Raza", "Siddiqui", "Hashmi", "Mirza", "Bhatti",
  "Javed", "Aslam", "Iqbal", "Anwar", "Rana", "Saleem", "Khawaja", "Latif", "Farooqi", "Nawaz",
];
const FIRM_A = [
  "Falak", "Kohsar", "Zarnigar", "Noorbagh", "Silverline", "Greenfield", "Bluestone", "Seven Rivers",
  "Sunrise", "Evergreen", "Crescent Peak", "Shahbaz", "Gulnar", "Zafran", "Rawal", "Chenab Star",
  "Margalla Rise", "Tarbela", "Indigo Bay", "Sohni", "Kahkashan", "Aftab", "Mahtab", "Barkat",
  "Ittehad", "Nayab", "Qamar", "Roshan", "Safeer", "Tabeer", "Umeed", "Wafa", "Yaqoot", "Zeenat",
  "Northwind", "Copperleaf", "Ironbridge", "Clearwater", "Highland", "Kestrel",
];
const SECTORS: { sector: string; suffix: string[]; nature: Member["nature"][] }[] = [
  { sector: "Textile", suffix: ["Textiles", "Weaves", "Fabrics", "Spinning Mills"], nature: ["Manufacturer", "Exporter"] },
  { sector: "Surgical", suffix: ["Surgical", "Instruments"], nature: ["Manufacturer", "Exporter"] },
  { sector: "Sports goods", suffix: ["Sports", "Sportswear"], nature: ["Manufacturer", "Exporter"] },
  { sector: "Leather", suffix: ["Leather", "Tanneries"], nature: ["Manufacturer", "Exporter"] },
  { sector: "Food", suffix: ["Foods", "Rice Mills", "Agro"], nature: ["Manufacturer", "Exporter", "Trader"] },
  { sector: "Chemicals", suffix: ["Chemicals", "Polymers"], nature: ["Manufacturer", "Importer"] },
  { sector: "Steel", suffix: ["Steel", "Engineering"], nature: ["Manufacturer", "Trader"] },
  { sector: "Plastics", suffix: ["Plastics", "Packaging"], nature: ["Manufacturer"] },
  { sector: "Services", suffix: ["Logistics", "Consultants", "Solutions"], nature: ["Services"] },
  { sector: "Trading", suffix: ["Traders", "Enterprises", "Corporation"], nature: ["Trader", "Importer"] },
];
const CITIES = ["Lahore", "Faisalabad", "Sialkot", "Gujranwala", "Multan", "Kasur", "Sheikhupura"];
const MARKETS = ["Germany", "China", "UAE", "USA", "UK", "Italy", "Spain", "Turkey", "Saudi Arabia", "Netherlands"];

function person(gender: Gender, designation: string): Person {
  const first = gender === "Male" ? pick(MALE) : pick(FEMALE);
  const last = pick(SURNAMES);
  return {
    name: `${first} ${last}`,
    fatherName: `${pick(MALE)} ${last}`,
    gender,
    cnic: `${pick(["35202", "33100", "34603", "34101", "36302"])}-${pad(int(0, 9999999), 7)}-${int(1, 9)}`,
    cnicExpiry: addDays(DEMO_TODAY, int(-40, 3000)),
    designation,
    mobile: `03${int(0, 4)}${int(0, 9)}-${pad(int(0, 9999999), 7)}`,
  };
}

// ---------- chart of accounts (subset of SRS A1) ----------
const ACCOUNTS: Account[] = [
  { code: "1-01-001", name: "Cash in hand — Membership counter", group: "Assets" },
  { code: "1-02-001", name: "Bank — Current account (Main)", group: "Assets" },
  { code: "1-02-002", name: "Bank — Collection account (1Link / gateway)", group: "Assets" },
  { code: "1-03-001", name: "Member receivables (control)", group: "Assets" },
  { code: "2-01-001", name: "Member advances", group: "Liabilities" },
  { code: "2-02-001", name: "Deferred income — membership", group: "Liabilities" },
  { code: "3-01-001", name: "General fund", group: "Funds" },
  { code: "4-01-001", name: "Admission fee", group: "Income" },
  { code: "4-01-002", name: "Annual subscription — Corporate", group: "Income" },
  { code: "4-01-003", name: "Annual subscription — Associate", group: "Income" },
  { code: "4-01-004", name: "Late renewal surcharge", group: "Income" },
  { code: "4-02-001", name: "Visa recommendation letters", group: "Income" },
  { code: "4-02-002", name: "Certificates of Origin", group: "Income" },
  { code: "4-02-003", name: "Attestation", group: "Income" },
  { code: "4-02-004", name: "Other letters", group: "Income" },
  { code: "4-03-001", name: "Event fees", group: "Income" },
  { code: "4-04-001", name: "Nomination fees", group: "Income" },
  { code: "5-01-001", name: "Salaries and benefits", group: "Expenditure" },
  { code: "5-02-001", name: "Utilities", group: "Expenditure" },
  { code: "5-03-001", name: "Printing and stationery", group: "Expenditure" },
  { code: "5-04-001", name: "Bank charges", group: "Expenditure" },
];

export function incomeAccountFor(head: InvoiceHead, cls?: MemberClass): string {
  switch (head) {
    case "Admission fee": return "4-01-001";
    case "Annual subscription": return cls === "Associate" ? "4-01-003" : "4-01-002";
    case "Late renewal surcharge": return "4-01-004";
    case "Visa recommendation letter": return "4-02-001";
    case "Certificate of Origin": return "4-02-002";
    case "Document attestation": return "4-02-003";
    case "Event registration": return "4-03-001";
    case "Nomination fee": return "4-04-001";
  }
}

const STAFF: Staff[] = [
  { id: "S1", name: "Tariq Mehmood", role: "Secretary General" },
  { id: "S2", name: "Nasreen Akhtar", role: "Membership Officer" },
  { id: "S3", name: "Fahad Rasheed", role: "Services Officer" },
  { id: "S4", name: "Shoaib Anjum", role: "Accounts Officer" },
  { id: "S5", name: "Bushra Kanwal", role: "Record Room" },
  { id: "S6", name: "Gateway (auto)", role: "System" },
];

const monthName = (ym: string) =>
  ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"][Number(ym.slice(5, 7)) - 1] + " " + ym.slice(0, 4);

// ---------- generator ----------
export function buildSeed(): Db {
  rand = mulberry32(2026);

  const members: Member[] = [];
  const invoices: Invoice[] = [];
  const vouchers: Voucher[] = [];
  const services: ServiceRequest[] = [];
  const history: HistoryEvent[] = [];
  const approvals: Approval[] = [];
  const audit: AuditEntry[] = [];

  const counters: Record<string, number> = {};
  const next = (key: string) => (counters[key] = (counters[key] ?? 0) + 1);
  const fy = (d: string) => (d.slice(5, 7) >= "07" ? Number(d.slice(0, 4)) : Number(d.slice(0, 4)) - 1);
  let histN = 0;
  const addHistory = (memberId: string, date: string, area: HistoryEvent["area"], text: string, ref?: string) =>
    history.push({ id: `H${++histN}`, memberId, date, area, text, ref });

  /** Create invoice (+ receipt voucher if paid). */
  function bill(
    m: Member,
    head: InvoiceHead,
    amount: number,
    issueDate: string,
    paidOn: string | null,
    ref?: string,
  ): Invoice {
    const year = issueDate.slice(0, 4);
    const inv: Invoice = {
      id: `I${invoices.length + 1}`,
      invoiceNo: `INV-${year}-${pad(next("INV" + year), 5)}`,
      memberId: m.id,
      head,
      amount,
      issueDate,
      dueDate: addDays(issueDate, 30),
      paid: paidOn ? amount : 0,
      status: paidOn ? "Paid" : "Open",
      ref,
    };
    invoices.push(inv);
    if (paidOn) {
      const mode = pick(["Online (card)", "1Link", "1Link", "JazzCash", "Easypaisa", "Bank deposit", "Cheque", "Cash"] as const);
      const isCash = mode === "Cash";
      const type = isCash ? "CRV" : "BRV";
      const vy = String(fy(paidOn));
      const bankAcc = isCash ? "1-01-001" : mode === "Bank deposit" || mode === "Cheque" ? "1-02-001" : "1-02-002";
      vouchers.push({
        id: `V${vouchers.length + 1}`,
        voucherNo: `${type}-${vy}-${pad(next(type + vy), 4)}`,
        type,
        date: paidOn,
        narration: `${head} — ${m.firmName} (${m.memberNo.startsWith("CH/") ? m.memberNo : "applicant"}) against ${inv.invoiceNo}`,
        lines: [
          { account: bankAcc, debit: amount, credit: 0 },
          { account: incomeAccountFor(head, m.memberClass), debit: 0, credit: amount },
        ],
        memberId: m.id,
        invoiceId: inv.id,
        source: head.includes("subscription") || head.includes("Admission") || head.includes("surcharge") ? "Membership" : head === "Nomination fee" ? "Elections" : "Services",
        status: "Posted",
        preparedBy: mode === "Cash" ? "Nasreen Akhtar" : "Gateway (auto)",
        approvedBy: "Shoaib Anjum",
        mode,
      });
    }
    return inv;
  }

  // --- members ---
  const N = 148;
  const usedNames = new Set<string>();
  for (let i = 1; i <= N; i++) {
    const cls: MemberClass = chance(0.55) ? "Corporate" : "Associate";
    const s = pick(SECTORS);
    const gender: Gender = chance(s.sector === "Textile" || s.sector === "Services" ? 0.22 : 0.12) ? "Female" : "Male";
    const joinYear = int(2009, 2026);
    const joinDate = `${joinYear}-${pad(int(1, 12), 2)}-${pad(int(1, 28), 2)}`;
    const safeJoin = joinDate > DEMO_TODAY ? daysAgo(int(20, 60)) : joinDate;
    const bt = cls === "Corporate" ? pick(["Private Limited", "Private Limited", "Public Limited", "Partnership"] as const) : pick(["Sole Proprietor", "Sole Proprietor", "Partnership", "AOP"] as const);
    let firm = "";
    do {
      firm = `${pick(FIRM_A)} ${pick(s.suffix)}${bt === "Private Limited" ? " (Pvt) Ltd" : bt === "Public Limited" ? " Ltd" : ""}`;
    } while (usedNames.has(firm));
    usedNames.add(firm);
    const rep = person(gender, bt === "Sole Proprietor" ? "Proprietor" : bt === "Partnership" ? "Managing Partner" : "Director");

    // status distribution tuned for the demo story
    const r = rand();
    let status: MemberStatus =
      r < 0.52 ? "Active" : r < 0.82 ? "Due for renewal" : r < 0.92 ? "Defaulter" : r < 0.94 ? "Suspended" : r < 0.97 ? "Cancelled" : "Applied";
    if (Number(safeJoin.slice(0, 4)) >= 2026 && status !== "Applied") status = "Active";

    const m: Member = {
      id: `M${pad(i, 4)}`,
      memberNo: `CH/${cls[0]}/${safeJoin.slice(0, 4)}/${pad(100 + i, 5)}`,
      firmName: firm,
      businessType: bt,
      nature: pick(s.nature),
      sector: s.sector,
      city: pick(CITIES),
      memberClass: cls,
      status,
      joinDate: safeJoin,
      expiryDate: status === "Active" ? `${MEMBERSHIP_YEAR}-12-31` : status === "Defaulter" ? "2025-12-31" : "2026-12-31",
      ntn: `${pad(int(0, 9999999), 7)}-${int(0, 9)}`,
      email: `info@${firm.toLowerCase().replace(/\(pvt\) ltd|ltd/g, "").replace(/[^a-z]/g, "").slice(0, 18)}.pk`,
      employees: cls === "Corporate" ? int(40, 1200) : int(3, 60),
      exportMarkets: s.nature.includes("Exporter") ? Array.from(new Set([pick(MARKETS), pick(MARKETS), pick(MARKETS)])) : [],
      rep,
      partners: bt === "Sole Proprietor" ? [] : [person(chance(0.15) ? "Female" : "Male", bt === "Partnership" ? "Partner" : "Director")],
      gender,
      photoHue: int(0, 359),
    };
    if (status === "Applied") {
      m.memberNo = "— (pending)";
      m.joinDate = daysAgo(int(1, 9));
    }
    members.push(m);
  }

  // No two representatives share a name (reads better in the demo). Deterministic, no random draws.
  {
    const used = new Set<string>();
    for (const m of members) {
      let name = m.rep.name;
      if (used.has(name)) {
        const first = name.split(" ")[0];
        const start = SURNAMES.indexOf(name.split(" ").slice(1).join(" "));
        for (let k = 1; k <= SURNAMES.length && used.has(name); k++) name = `${first} ${SURNAMES[(start + k) % SURNAMES.length]}`;
        m.rep.name = name;
      }
      used.add(name);
    }
  }

  // A few authorized reps with CNIC expiring soon (expiry-tracking story)
  members.filter((m) => m.status === "Active").slice(3, 14).forEach((m, k) => {
    m.rep.cnicExpiry = addDays(DEMO_TODAY, [-12, -3, 6, 11, 18, 23, 29, 41, 52, 67, 84][k]);
  });

  // --- membership billing & history ---
  for (const m of members) {
    const f = FEES[m.memberClass];
    if (m.status === "Applied") {
      bill(m, "Admission fee", f.admission, m.joinDate, m.joinDate);
      approvals.push({
        id: `A${approvals.length + 1}`,
        kind: "New membership",
        title: `New ${m.memberClass} membership — ${m.firmName}`,
        memberId: m.id,
        amount: f.admission,
        submittedAt: at(m.joinDate),
        submittedBy: "Nasreen Akhtar",
        level: "Secretary General",
        status: "Pending",
      });
      addHistory(m.id, m.joinDate, "Membership", `Applied for ${m.memberClass} membership; admission fee Rs. ${f.admission.toLocaleString("en-PK")} paid`);
      continue;
    }

    bill(m, "Admission fee", f.admission, m.joinDate, m.joinDate);
    addHistory(m.id, m.joinDate, "Membership", `Joined the Chamber as ${m.memberClass} member, membership no. ${m.memberNo}`);

    const startYear = Math.max(Number(m.joinDate.slice(0, 4)) + 1, 2023);
    // renewals before 2023 come from the legacy paper register (migrated history, no ledger lines)
    for (let y = Number(m.joinDate.slice(0, 4)) + 1; y < startYear; y++) {
      addHistory(m.id, `${y - 1}-12-${pad(5 + ((y * 7 + Number(m.id.slice(1))) % 20), 2)}`, "Membership", `Renewed membership for ${y}`, "Legacy register");
    }
    for (let y = startYear; y <= MEMBERSHIP_YEAR; y++) {
      const issue = y === MEMBERSHIP_YEAR ? addDays(RENEWAL_OPENED, int(0, 3)) : `${y - 1}-11-0${int(1, 5)}`;
      let paidOn: string | null = addDays(issue, int(3, 50));
      if (y === MEMBERSHIP_YEAR) {
        paidOn = m.status === "Active" ? addDays(issue, int(1, 44)) : null;
        if (paidOn && paidOn > DEMO_TODAY) paidOn = daysAgo(int(0, 6));
      }
      if (y === MEMBERSHIP_YEAR - 1 && (m.status === "Defaulter" || m.status === "Suspended")) paidOn = null;
      if (m.status === "Cancelled" && y >= 2026) break;
      bill(m, "Annual subscription", f.annual, issue, paidOn, `Membership year ${y}`);
      if (y === MEMBERSHIP_YEAR - 1 && !paidOn) {
        bill(m, "Late renewal surcharge", FEES.lateSurcharge, "2026-01-01", null, `Membership year ${y}`);
      }
      if (paidOn) addHistory(m.id, paidOn, "Membership", `Renewed membership for ${y}`);
      if (y === MEMBERSHIP_YEAR - 1 && m.status === "Defaulter") addHistory(m.id, "2026-01-01", "Membership", `Marked Defaulter — ${y} subscription unpaid after deadline`);
    }
    if (m.status === "Suspended") addHistory(m.id, "2026-06-15", "Membership", "Membership suspended by Executive Committee (dues outstanding)");
    if (m.status === "Cancelled") addHistory(m.id, "2026-03-10", "Membership", "Membership cancelled on request (firm closed); record kept read-only");
  }

  // class change story for a few
  members.filter((m) => m.memberClass === "Corporate" && m.joinDate < "2020-01-01").slice(0, 6).forEach((m) => {
    const d = `${int(2020, 2023)}-07-01`;
    addHistory(m.id, d, "Membership", `Class changed from Associate to Corporate (fee difference paid)`);
  });

  // --- services (last 12 months) ---
  const eligible = members.filter((m) => m.status === "Active" || m.status === "Due for renewal");
  const exporters = eligible.filter((m) => m.exportMarkets.length > 0);
  const COUNTRIES = ["Germany", "China", "UAE", "Turkey", "UK", "USA", "Italy", "Spain", "Saudi Arabia", "Netherlands", "France"];
  const PURPOSES = ["Business visit", "Exhibition", "Buyer meeting", "Trade fair"];
  for (let k = 0; k < 230; k++) {
    const t: ServiceType = pick([
      "Visa recommendation letter", "Visa recommendation letter", "Visa recommendation letter",
      "Certificate of Origin", "Certificate of Origin", "Document attestation", "Membership verification letter",
    ]);
    const m = t === "Certificate of Origin" && exporters.length ? pick(exporters) : pick(eligible);
    const date = daysAgo(int(2, 365));
    const fee =
      t === "Visa recommendation letter" ? FEES.visaLetter : t === "Certificate of Origin" ? FEES.certificateOfOrigin : t === "Document attestation" ? FEES.attestation : FEES.verificationLetter;
    const head: InvoiceHead =
      t === "Visa recommendation letter" ? "Visa recommendation letter" : t === "Certificate of Origin" ? "Certificate of Origin" : "Document attestation";
    const prefix = t === "Visa recommendation letter" ? "VL" : t === "Certificate of Origin" ? "CO" : t === "Document attestation" ? "AT" : "MV";
    const yr = date.slice(0, 4);
    const req: ServiceRequest = {
      id: `R${services.length + 1}`,
      requestNo: `${prefix}/${yr}/${pad(next(prefix + yr), 4)}`,
      type: t,
      memberId: m.id,
      status: "Issued",
      createdAt: at(date),
      channel: pick(["Portal", "Portal", "Counter", "WhatsApp"] as const),
      fee,
      approvedBy: "Tariq Mehmood",
      issuedAt: at(addDays(date, int(0, 2))),
    };
    if (t === "Visa recommendation letter") {
      req.country = pick(COUNTRIES);
      req.purpose = pick(PURPOSES);
      const n = int(1, 3);
      req.travellers = Array.from({ length: n }, (_, j) => {
        const p = j === 0 ? m.rep : person(chance(0.2) ? "Female" : "Male", pick(["Director", "Export Manager", "Marketing Manager"]));
        return { name: p.name, designation: p.designation, passportNo: `${pick(["AB", "CK", "DL", "FG"])}${pad(int(0, 9999999), 7)}`, passportExpiry: addDays(DEMO_TODAY, int(200, 2500)) };
      });
      req.travelDates = `${addDays(date, int(15, 30))} to ${addDays(date, int(35, 45))}`;
    }
    if (t === "Certificate of Origin") req.country = pick(m.exportMarkets.length ? m.exportMarkets : COUNTRIES);
    const inv = bill(m, head, fee, date, date, req.requestNo);
    req.invoiceId = inv.id;
    services.push(req);
    addHistory(
      m.id,
      date,
      "Services",
      t === "Visa recommendation letter"
        ? `Visa recommendation letter issued for ${req.country} (${req.travellers!.length} traveller${req.travellers!.length > 1 ? "s" : ""}), letter no. ${req.requestNo}`
        : t === "Certificate of Origin"
          ? `Certificate of Origin issued for shipment to ${req.country}, no. ${req.requestNo}`
          : `${t} issued, no. ${req.requestNo}`,
      req.requestNo,
    );
  }

  // pending service requests awaiting Secretary General
  const pendingSpecs: { t: ServiceType; country?: string; daysBack: number; channel: ServiceRequest["channel"] }[] = [
    { t: "Visa recommendation letter", country: "Germany", daysBack: 0, channel: "Portal" },
    { t: "Visa recommendation letter", country: "China", daysBack: 1, channel: "WhatsApp" },
    { t: "Visa recommendation letter", country: "UAE", daysBack: 1, channel: "Portal" },
    { t: "Certificate of Origin", country: "Netherlands", daysBack: 0, channel: "Counter" },
  ];
  pendingSpecs.forEach((p, k) => {
    const m = p.t === "Certificate of Origin" ? exporters[k + 5] : eligible.filter((x) => x.status === "Active")[k * 7 + 2];
    const prefix = p.t === "Visa recommendation letter" ? "VL" : "CO";
    const fee = p.t === "Visa recommendation letter" ? FEES.visaLetter : FEES.certificateOfOrigin;
    const date = daysAgo(p.daysBack);
    const req: ServiceRequest = {
      id: `R${services.length + 1}`,
      requestNo: `${prefix}/2026/${pad(next(prefix + "2026"), 4)}`,
      type: p.t,
      memberId: m.id,
      status: "Under review",
      createdAt: at(date, int(9, 11)),
      channel: p.channel,
      country: p.country,
      fee,
    };
    if (p.t === "Visa recommendation letter") {
      req.purpose = pick(PURPOSES);
      req.travellers = [
        { name: m.rep.name, designation: m.rep.designation, passportNo: `CK${pad(int(0, 9999999), 7)}`, passportExpiry: addDays(DEMO_TODAY, int(400, 2000)) },
      ];
      req.travelDates = `${addDays(DEMO_TODAY, 24)} to ${addDays(DEMO_TODAY, 33)}`;
    }
    const inv = bill(m, p.t === "Visa recommendation letter" ? "Visa recommendation letter" : "Certificate of Origin", fee, date, date, req.requestNo);
    req.invoiceId = inv.id;
    services.push(req);
    approvals.push({
      id: `A${approvals.length + 1}`,
      kind: "Service request",
      title: `${p.t}${p.country ? ` — ${p.country}` : ""} for ${m.firmName}`,
      memberId: m.id,
      refId: req.id,
      amount: fee,
      submittedAt: req.createdAt,
      submittedBy: "Fahad Rasheed",
      level: "Secretary General",
      status: "Pending",
    });
  });

  // change request + document review + waiver approvals
  const act = members.filter((m) => m.status === "Active");
  approvals.push(
    {
      id: `A${approvals.length + 1}`, kind: "Change request", title: `Change of authorized representative — ${act[20].firmName}`,
      memberId: act[20].id, submittedAt: at(daysAgo(2)), submittedBy: "Nasreen Akhtar", level: "Secretary General", status: "Pending",
    },
    {
      id: `A${approvals.length + 2}`, kind: "Document review", title: `Renewed CNIC uploaded — ${act[4].firmName}`,
      memberId: act[4].id, submittedAt: at(daysAgo(1)), submittedBy: "Member portal", level: "Secretary General", status: "Pending",
    },
    {
      id: `A${approvals.length + 3}`, kind: "Fee waiver", title: `Late surcharge waiver request — ${members.find((m) => m.status === "Defaulter")!.firmName}`,
      memberId: members.find((m) => m.status === "Defaulter")!.id, amount: FEES.lateSurcharge, submittedAt: at(daysAgo(3)),
      submittedBy: "Shoaib Anjum", level: "Two-officer", status: "Pending",
    },
  );

  // --- elections (2 past terms) ---
  const elections: Election[] = [];
  const posts = ["President", "Senior Vice President", "Vice President"];
  for (const [term, date] of [["2025–26", "2025-09-27"], ["2026–27", "2026-09-26"]] as const) {
    const pool = members.filter((m) => m.joinDate < "2023-01-01" && (m.status === "Active" || m.status === "Due for renewal"));
    const off = term === "2025–26" ? 0 : 9;
    const results: ElectionResult[] = [];
    posts.forEach((post, p) => {
      const cands = [pool[off + p * 2], pool[off + p * 2 + 1]];
      const v1 = int(380, 620), v2 = int(150, 360);
      results.push({ memberId: cands[0].id, post, votes: v1, rank: 1, outcome: "Won" });
      results.push({ memberId: cands[1].id, post, votes: v2, rank: 2, outcome: "Lost" });
    });
    const ec = pool.slice(off + 20, off + 40);
    const ecVotes = ec.map(() => int(140, 560)).sort((a, b) => b - a);
    ec.forEach((m, k) =>
      results.push({ memberId: m.id, post: `Executive Committee (${m.memberClass})`, votes: ecVotes[k], rank: k + 1, outcome: k < 12 ? "Won" : "Lost" }),
    );
    // Size the result to this Chamber: voters = firms eligible then; votes scaled to the ballots cast.
    // (The draws are kept so the rest of the seed is unchanged.)
    void int(820, 900);
    const voters = pool.length;
    const turnoutPct = int(61, 74);
    const ballots = Math.round((voters * turnoutPct) / 100);
    for (const r of results) r.votes = Math.max(1, Math.round((r.votes * ballots) / 1000));
    elections.push({ id: `E${term}`, term, pollingDate: date, turnoutPct, voters, results });
    for (const r of results) {
      addHistory(r.memberId, date, "Elections", `Election ${term}: ${r.post} — secured ${r.votes} votes, rank ${r.rank}, declared ${r.outcome === "Won" ? "elected" : "defeated"}`);
      if (r.outcome === "Won") {
        const from = addDays(date, 5);
        addHistory(r.memberId, from, "Offices", `${r.post.startsWith("Executive") ? "Executive Committee member" : r.post} for term ${term}`);
      }
    }
  }

  // --- committees ---
  const STANDING = ["Taxation", "Exports", "Industry", "Banking & Finance", "Small Traders", "Women Entrepreneurs", "Environment", "Law & Order"];
  const DEPT = ["Finance", "Membership", "Services & Certificates", "Admin & HR", "Events", "IT"];
  const committees: Committee[] = [];
  const pool = members.filter((m) => m.status === "Active");
  STANDING.forEach((name, k) => {
    const src = name === "Women Entrepreneurs" ? pool.filter((m) => m.gender === "Female") : pool;
    const ids = Array.from(new Set(Array.from({ length: int(7, 12) }, () => pick(src).id)));
    committees.push({ id: `C${k + 1}`, name: `Standing Committee on ${name}`, type: "Standing", chairId: ids[0], memberIds: ids, seats: 15 });
    ids.forEach((id, j) => addHistory(id, "2026-10-15", "Committees", `${j === 0 ? "Convener" : "Member"}, Standing Committee on ${name} (term 2026–27)`));
  });
  const ecWinners = elections[1].results.filter((r) => r.outcome === "Won" && r.post.startsWith("Executive")).map((r) => r.memberId);
  DEPT.forEach((name, k) => {
    const ids = ecWinners.slice(k, k + 3);
    committees.push({ id: `C${STANDING.length + k + 1}`, name: `${name} Committee`, type: "Departmental", chairId: ids[0], memberIds: ids, seats: 5 });
  });

  // --- diary ---
  const diary: DiaryEntry[] = [];
  const PARTIES = ["FBR Regional Tax Office", "DGTO", "TDAP", "SECP", "Ministry of Commerce", "Embassy of Germany", "District Administration", "Customs Collectorate"];
  const SUBJECTS = ["Circular on withholding tax rates", "Request for list of exporters", "Annual return reminder", "Trade delegation invitation", "Clarification on SRO", "Meeting notice — export facilitation", "Verification of chamber letter", "Budget proposals invited"];
  // Each party gets subjects that fit it, inward and outward. The two random draws below are kept
  // (party, then a subject index) so the rest of the seed stays identical.
  const LETTERS: Record<string, { in: string[]; out: string[] }> = {
    "FBR Regional Tax Office": { in: ["Circular on withholding tax rates", "Budget proposals invited"], out: ["Budget proposals 2027–28 from members", "Members' concerns on withholding tax"] },
    DGTO: { in: ["Annual return reminder", "Election schedule guidelines"], out: ["Annual return and audited accounts", "Executive Committee list for record"] },
    TDAP: { in: ["Trade delegation invitation", "Request for list of exporters"], out: ["List of exporters (textile, surgical, sports)", "Nominations for trade delegation"] },
    SECP: { in: ["Clarification on companies' annual filings"], out: ["Request for awareness session on e-filing"] },
    "Ministry of Commerce": { in: ["Meeting notice — export facilitation", "Budget proposals invited"], out: ["Trade policy proposals", "Confirmation of attendance — export facilitation"] },
    "Embassy of Germany": { in: ["Verification of chamber letter", "Trade fair invitation — Frankfurt"], out: ["Confirmation of visa recommendation letters", "Member delegation for trade fair"] },
    "District Administration": { in: ["Meeting notice — price control committee"], out: ["Traffic plan for industrial area"] },
    "Customs Collectorate": { in: ["Clarification on SRO", "Notice on revised valuation rulings"], out: ["Members' concerns on valuation rulings"] },
  };
  for (let k = 0; k < 46; k++) {
    const inward = chance(0.6);
    const d = daysAgo(int(0, 60));
    const yr = d.slice(0, 4);
    diary.push({
      id: `D${k + 1}`,
      diaryNo: `CH/${inward ? "IN" : "OUT"}/${yr}/${pad(next((inward ? "IN" : "OUT") + yr) + (inward ? 400 : 290), 6)}`,
      direction: inward ? "Inward" : "Outward",
      date: d,
      ...(() => {
        const party = pick(PARTIES);
        const list = LETTERS[party][inward ? "in" : "out"];
        return { party, subject: list[SUBJECTS.indexOf(pick(SUBJECTS)) % list.length] };
      })(),
      markedTo: pick(["Secretary General", "Accounts Officer", "Services Officer", "Membership Officer"]),
      status: inward ? pick(["Received", "Marked", "Under process", "Replied", "Filed"] as const) : pick(["Dispatched", "Filed"] as const),
    });
  }
  diary.sort((a, b) => (a.date < b.date ? 1 : -1));

  // --- running expenses (manual payment vouchers, two signatures) — fixed amounts, no randomness ---
  const EXPENSES: [string, string, number, string][] = [
    ["5-01-001", "Staff salaries", 1_180_000, "25"],
    ["5-02-001", "Electricity, gas and internet — Chamber House", 96_400, "10"],
    ["5-03-001", "Printing of letterheads and certificate stock", 28_500, "14"],
    ["5-04-001", "Bank and payment gateway charges", 11_250, "28"],
  ];
  for (let mo = 0; mo < 6; mo++) {
    const ym = new Date(Date.UTC(2026, 6 + mo, 1)).toISOString().slice(0, 7);
    for (const [acc, text, base, day] of EXPENSES) {
      const d = `${ym}-${day}`;
      if (d > DEMO_TODAY) continue;
      const amount = base + ((mo * 7919) % 9) * 1000 * (acc === "5-01-001" ? 4 : 1);
      vouchers.push({
        id: `V${vouchers.length + 1}`,
        voucherNo: `BPV-2026-${pad(next("BPV2026"), 4)}`,
        type: "BPV",
        date: d,
        narration: `${text} — ${monthName(ym)}`,
        lines: [
          { account: acc, debit: amount, credit: 0 },
          { account: "1-02-001", debit: 0, credit: amount },
        ],
        source: "Manual",
        status: "Posted",
        preparedBy: "Shoaib Anjum",
        approvedBy: "Tariq Mehmood",
        mode: "Cheque",
      });
    }
  }

  // --- audit (recent) ---
  const ACTIONS = [
    ["Nasreen Akhtar", "Approved document", "CNIC — authorized representative"],
    ["Shoaib Anjum", "Posted voucher", "BRV batch — gateway settlement"],
    ["Fahad Rasheed", "Reviewed request", "Visa letter"],
    ["Tariq Mehmood", "Approved", "Certificate of Origin"],
    ["Bushra Kanwal", "Diary entry", "Inward letter"],
    ["Gateway (auto)", "Payment received", "Renewal invoice"],
  ] as const;
  for (let k = 0; k < 40; k++) {
    const a = pick(ACTIONS);
    audit.push({ id: `L${k + 1}`, at: at(daysAgo(int(0, 7))), user: a[0], action: a[1], record: a[2] });
  }
  audit.sort((a, b) => (a.at < b.at ? 1 : -1));

  // --- WhatsApp threads (no randomness, so the numbers above never shift) ---
  const wa: WaThread[] = [];
  const t = (d: string, hm: string) => `${d}T${hm}:00+05:00`;
  const chinaReq = services.find((r) => r.channel === "WhatsApp" && r.status === "Under review" && r.country === "China");
  if (chinaReq) {
    const m = members.find((x) => x.id === chinaReq.memberId)!;
    const d = chinaReq.createdAt.slice(0, 10);
    const inv = invoices.find((i) => i.id === chinaReq.invoiceId)!;
    wa.push({
      id: "W1",
      memberId: m.id,
      phone: m.rep.mobile,
      messages: [
        { id: "W1-1", at: t(d, "09:02"), from: "member", text: "السلام علیکم، مجھے چین کے لیے ویزا لیٹر چاہیے۔ اگلے مہینے کینٹن فیئر جا رہا ہوں۔" },
        { id: "W1-2", at: t(d, "09:02"), from: "chamber", via: "AI Munshi", status: "read", text: `وعلیکم السلام ${m.rep.name} صاحب۔ ${m.firmName} (${m.memberNo}) کی ممبرشپ فعال ہے۔ براہِ کرم پاسپورٹ کی کاپی اور سفر کی تاریخیں بھیج دیں۔` },
        { id: "W1-3", at: t(d, "09:06"), from: "member", text: "پاسپورٹ کی کاپی بھیج دی ہے۔ تاریخیں پورٹل پر لکھ دی ہیں۔" },
        { id: "W1-4", at: t(d, "09:06"), from: "chamber", via: "AI Munshi", status: "read", text: `شکریہ۔ فیس Rs. ${chinaReq.fee.toLocaleString("en-PK")} ہے۔ نیچے دیے گئے لنک سے ادائیگی کر دیں۔`, attachment: { kind: "payment", label: `Pay Rs. ${chinaReq.fee.toLocaleString("en-PK")} · ${inv.invoiceNo}`, refId: inv.id } },
        { id: "W1-5", at: t(d, "09:11"), from: "chamber", via: "AI Munshi", status: "read", text: `ادائیگی موصول ہو گئی۔ آپ کی درخواست ${chinaReq.requestNo} سیکرٹری جنرل کی منظوری کے لیے بھیج دی گئی ہے۔ منظوری کے بعد لیٹر یہیں موصول ہو جائے گا۔` },
      ],
    });
  }
  const dues = members.find((m) => m.status === "Due for renewal" && m.rep.gender === "Female");
  if (dues) {
    const d = daysAgo(3);
    wa.push({
      id: "W2",
      memberId: dues.id,
      phone: dues.rep.mobile,
      messages: [
        { id: "W2-1", at: t(d, "16:40"), from: "member", text: "Assalam o Alaikum. What is due on our membership?" },
        { id: "W2-2", at: t(d, "16:40"), from: "chamber", via: "AI Munshi", status: "read", text: `Walaikum Assalam ${dues.rep.name}. ${dues.firmName} has Rs. ${FEES[dues.memberClass].annual.toLocaleString("en-PK")} due: annual subscription ${MEMBERSHIP_YEAR}. The renewal deadline is 31 Dec ${MEMBERSHIP_YEAR - 1}.` },
      ],
    });
  }
  // the member who asks for a Germany visa letter live in the demo (moment 2)
  const demoMember = members.find(
    (m) => m.status === "Active" && m.memberClass === "Corporate" && m.exportMarkets.includes("Germany") && !services.some((r) => r.memberId === m.id && r.status === "Under review"),
  ) ?? members.find((m) => m.status === "Active")!;
  wa.push({
    id: "W3",
    memberId: demoMember.id,
    phone: demoMember.rep.mobile,
    messages: [
      { id: "W3-1", at: t(daysAgo(40), "11:15"), from: "member", text: "Certificate of Origin mil gaya, shukriya." },
      { id: "W3-2", at: t(daysAgo(40), "11:15"), from: "chamber", via: "AI Munshi", status: "read", text: "Khushi hui. Koi aur khidmat ho to batayein." },
    ],
  });

  history.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  vouchers.sort((a, b) => (a.date < b.date ? 1 : -1));

  return {
    today: DEMO_TODAY,
    members,
    invoices,
    vouchers,
    accounts: ACCOUNTS,
    services,
    approvals,
    history,
    committees,
    elections,
    diary,
    audit,
    staff: STAFF,
    wa,
  };
}


