// The 35 modules from "Chamber – Comprehensive Integrated ERP Solution" and what this demo shows of each.
// "demo" = working screen in this build, "partly" = a piece of it is shown, "roadmap" = planned (phase from SRS §24).

export type Coverage = "demo" | "partly" | "roadmap";
export interface ModuleInfo {
  no: number;
  name: string;
  coverage: Coverage;
  /** what the demo shows, or where it is planned */
  note: string;
  href?: string;
  phase?: 1 | 2 | 3 | 4;
}

export const MODULE_GROUPS: { code: string; title: string; modules: ModuleInfo[] }[] = [
  {
    code: "A",
    title: "Website, membership & member services",
    modules: [
      { no: 1, name: "Public Website Management", coverage: "partly", note: "Public QR verification page for letters and certificates", href: "/verify", phase: 2 },
      { no: 2, name: "Member Online Portal", coverage: "partly", note: "Self-service on WhatsApp: requests, dues, payment, letters", href: "/whatsapp", phase: 2 },
      { no: 3, name: "Membership Management", coverage: "demo", note: "Member register, Member 360, status changes with approval, renewals", href: "/members", phase: 1 },
      { no: 4, name: "Member Services & Facilitation", coverage: "demo", note: "Visa letters and Certificates of Origin, checks, approval, issue", href: "/services", phase: 2 },
      { no: 5, name: "Certificates & ID Cards Management", coverage: "partly", note: "Certificates with QR verification; ID cards planned", href: "/services", phase: 1 },
      { no: 6, name: "Letters, Diary & Correspondence Management", coverage: "demo", note: "Inward/outward diary with automatic numbers and lifecycle", href: "/diary", phase: 2 },
    ],
  },
  {
    code: "B",
    title: "Governance, elections & administration",
    modules: [
      { no: 7, name: "Elections & Voter Management", coverage: "demo", note: "Rule-based voter list with reasons, schedule, results archive", href: "/elections", phase: 3 },
      { no: 8, name: "Approvals & Workflow Management", coverage: "demo", note: "Approval inbox, two-officer rule, President-level decisions", href: "/approvals", phase: 1 },
      { no: 9, name: "Board, Executive Committee & Meeting Management", coverage: "partly", note: "Executive Committee from election results; meetings planned", href: "/elections", phase: 3 },
      { no: 10, name: "Committees & Subcommittee Management", coverage: "demo", note: "Standing and departmental committees, seats, good-standing checks", href: "/committees", phase: 3 },
      { no: 11, name: "Administration & Office Management", coverage: "roadmap", note: "Office files, physical file movement, scanned copies", phase: 2 },
      { no: 12, name: "Security Centre & System Administration", coverage: "partly", note: "Audit trail of every action (below); users and roles planned", href: "#audit", phase: 1 },
    ],
  },
  {
    code: "C",
    title: "Communication & operational management",
    modules: [
      { no: 13, name: "WhatsApp Desk & Chatbot", coverage: "demo", note: "Urdu/English chat, payments, letters delivered, reminders", href: "/whatsapp", phase: 2 },
      { no: 14, name: "Task, Mail & Project Management", coverage: "roadmap", note: "Tasks assigned from approvals and letters", phase: 4 },
      { no: 15, name: "Token & Queue Management", coverage: "roadmap", note: "Counter tokens for services desk", phase: 4 },
      { no: 16, name: "Complaint & Grievance Management", coverage: "roadmap", note: "Complaints from portal and WhatsApp", phase: 2 },
      { no: 17, name: "Customer Relationship Management (CRM)", coverage: "partly", note: "Member lifetime history and correspondence in Member 360", href: "/members", phase: 1 },
      { no: 18, name: "Event & Training Management", coverage: "roadmap", note: "Events, registrations, fees posted to accounts", phase: 3 },
    ],
  },
  {
    code: "D",
    title: "Financial & resource management",
    modules: [
      { no: 19, name: "Exhibition & Trade Fair Management", coverage: "roadmap", note: "Stalls, bookings and receipts", phase: 3 },
      { no: 20, name: "Accounts & Finance Management", coverage: "demo", note: "Vouchers posted automatically, income, trial balance", href: "/accounts", phase: 1 },
      { no: 21, name: "Budgeting & Financial Planning", coverage: "roadmap", note: "Budget vs actual by head", phase: 4 },
      { no: 22, name: "Fee Collection & Billing Management", coverage: "demo", note: "Fee invoices, renewals, payments posted to the ledger", href: "/accounts", phase: 1 },
      { no: 23, name: "Procurement & Purchase Management", coverage: "roadmap", note: "Purchase requests, approvals, payables", phase: 4 },
      { no: 24, name: "Inventory & Store Management", coverage: "roadmap", note: "Certificate stock and stationery", phase: 4 },
      { no: 25, name: "Fixed Assets & Property Management", coverage: "roadmap", note: "Asset register and depreciation", phase: 4 },
    ],
  },
  {
    code: "E",
    title: "Human resource & institutional management",
    modules: [
      { no: 26, name: "HR & Employee Management", coverage: "roadmap", note: "Staff records and roles", phase: 4 },
      { no: 27, name: "Payroll & Attendance Management", coverage: "roadmap", note: "Payroll posting to accounts", phase: 4 },
      { no: 28, name: "Employee Performance & Task Monitoring", coverage: "roadmap", note: "Pending work per officer", phase: 4 },
      { no: 29, name: "Legal Affairs & Dispute Resolution", coverage: "roadmap", note: "Disputes, summons, hearings, decisions", phase: 3 },
    ],
  },
  {
    code: "F",
    title: "Business development & chamber services",
    modules: [
      { no: 30, name: "Trade Promotion & Export Facilitation", coverage: "partly", note: "Visa letters and Certificates of Origin for exporters", href: "/services", phase: 2 },
      { no: 31, name: "Trade Delegation & International Relations", coverage: "roadmap", note: "Delegations, nominations, letters to embassies", phase: 3 },
      { no: 32, name: "Business Directory & Industrial Database", coverage: "partly", note: "Member search by sector, city and export market", href: "/members", phase: 2 },
      { no: 33, name: "Visitor & Gate Pass Management", coverage: "roadmap", note: "Visitor log and passes", phase: 4 },
    ],
  },
  {
    code: "G",
    title: "Management intelligence & digital archiving",
    modules: [
      { no: 34, name: "Reports, Analytics & Executive Dashboards", coverage: "demo", note: "Today dashboard, renewals, collections, defaulters", href: "/", phase: 1 },
      { no: 35, name: "AI-Based Management Reporting & Assistance", coverage: "demo", note: "AI Munshi: answers from records, drafts actions for your confirmation", href: "munshi", phase: 1 },
    ],
  },
];

export const ALL_MODULES = MODULE_GROUPS.flatMap((g) => g.modules);

/** The 15 mandatory technical requirements (section H) and how the demo shows each. */
export const TECH_REQUIREMENTS: { name: string; coverage: Coverage; note: string }[] = [
  { name: "Centralized database", coverage: "demo", note: "One data store behind every screen, WhatsApp and AI Munshi" },
  { name: "Role-based access control", coverage: "partly", note: "Signed in as Secretary General; approval authority by role" },
  { name: "Multi-level approval system", coverage: "demo", note: "Two-officer and President-level approvals" },
  { name: "Audit trail & accountability", coverage: "demo", note: "Every action time-stamped with the user (see below)" },
  { name: "Data integrity & anti-tampering", coverage: "partly", note: "Posted vouchers cannot be edited; tamper detection planned" },
  { name: "Records archiving & no-deletion policy", coverage: "demo", note: "Nothing is deleted: status changes, corrections by new entry" },
  { name: "Biometric & facial recognition", coverage: "roadmap", note: "Polling-day voter verification, subject to DGTO approval" },
  { name: "Task tracking & monitoring", coverage: "partly", note: "Approvals inbox and pending letters" },
  { name: "Integrated notifications", coverage: "demo", note: "WhatsApp messages and reminders; SMS and email planned" },
  { name: "Management dashboards", coverage: "demo", note: "Today dashboard; every figure links to its records" },
  { name: "Data security & encryption", coverage: "roadmap", note: "Production: encrypted storage and transport" },
  { name: "Automated backup & disaster recovery", coverage: "roadmap", note: "Production: scheduled backups and restore tests" },
  { name: "System integration", coverage: "partly", note: "AI Munshi works through the same API as the screens" },
  { name: "Document scanning & OCR", coverage: "roadmap", note: "Scanned letters and files, searchable" },
  { name: "Digital signatures", coverage: "partly", note: "Signed letters verifiable by QR code" },
];
