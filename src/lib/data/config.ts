// Demo-wide constants. Every name here is fictional.

export const PRODUCT = "AI Munshi x ERP";
export const VENDOR = "Accountio AI";

export const CHAMBER = {
  name: "Al-Mizan Chamber of Commerce & Industry",
  short: "AMCCI",
  urdu: "المیزان چیمبر آف کامرس اینڈ انڈسٹری",
};

/** The demo's "today" — demo day. All dates in the seed are relative to it. */
export const DEMO_TODAY = "2026-12-17";

/** Membership year runs Jan–Dec; renewals for 2027 open 1 Nov and close 31 Dec 2026. */
export const MEMBERSHIP_YEAR = 2027;
export const RENEWAL_OPENED = "2026-11-01";
export const RENEWAL_DEADLINE = "2026-12-31";

/** Fiscal year for accounts: 1 July – 30 June. */
export const FISCAL_YEAR_START = "2026-07-01";

export const FEES = {
  Corporate: { admission: 50000, annual: 30000 },
  Associate: { admission: 20000, annual: 12000 },
  lateSurcharge: 5000,
  visaLetter: 5000,
  certificateOfOrigin: 2000,
  attestation: 1000,
  verificationLetter: 1500,
  nomination: 25000,
} as const;

export const CURRENT_USER = {
  name: "Tariq Mehmood",
  role: "Secretary General",
  initials: "TM",
};

/** Next election (2027–28). Dates follow the SRS §6.1 schedule; the voter-list rules are configurable. */
export const NEXT_ELECTION = {
  term: "2027–28",
  schedule: [
    ["Voter list cutoff", "2027-06-30"],
    ["Provisional list displayed", "2027-07-10"],
    ["Objections (portal opens / closes)", "2027-07-10 → 2027-07-20"],
    ["Final voter list", "2027-08-01"],
    ["Nominations", "2027-08-05 → 2027-08-12"],
    ["Scrutiny", "2027-08-16"],
    ["Withdrawals", "2027-08-20"],
    ["Final candidates", "2027-08-22"],
    ["Polling", "2027-09-25"],
  ] as [string, string][],
  /** Minimum membership period before a firm can vote (as per the Chamber's rules). */
  minMembershipYears: 2,
};
