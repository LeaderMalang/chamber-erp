// Domain model for the Chamber demo. Mirrors the SRS (v4) at demo depth.

export type MemberClass = "Corporate" | "Associate";
export type Gender = "Male" | "Female";
export type MemberStatus =
  | "Applied"
  | "Active"
  | "Due for renewal"
  | "Defaulter"
  | "Suspended"
  | "Cancelled";

export type BusinessType =
  | "Sole Proprietor"
  | "Partnership"
  | "Private Limited"
  | "Public Limited"
  | "AOP";

export interface Person {
  name: string;
  fatherName: string;
  gender: Gender;
  cnic: string; // 13 digits, formatted 35202-1234567-1
  cnicExpiry: string; // ISO date
  designation: string;
  mobile: string;
}

export interface Member {
  id: string; // "M0001"
  memberNo: string; // "CH/C/2018/00123"
  firmName: string;
  businessType: BusinessType;
  nature: "Manufacturer" | "Exporter" | "Importer" | "Trader" | "Services";
  sector: string;
  city: string;
  memberClass: MemberClass;
  status: MemberStatus;
  joinDate: string;
  expiryDate: string; // membership valid until
  ntn: string;
  email: string;
  employees: number;
  exportMarkets: string[];
  rep: Person; // authorized representative
  partners: Person[];
  /** gender of the firm = gender of authorized representative (SRS 2.2) */
  gender: Gender;
  photoHue: number; // avatar colour, no real photos
}

export type InvoiceHead =
  | "Admission fee"
  | "Annual subscription"
  | "Late renewal surcharge"
  | "Visa recommendation letter"
  | "Certificate of Origin"
  | "Document attestation"
  | "Event registration"
  | "Nomination fee";

export interface Invoice {
  id: string;
  invoiceNo: string; // INV-2026-00123
  memberId: string;
  head: InvoiceHead;
  amount: number;
  issueDate: string;
  dueDate: string;
  paid: number;
  status: "Open" | "Paid" | "Part paid" | "Cancelled";
  ref?: string; // source document, e.g. service request no.
}

export type VoucherType = "CRV" | "CPV" | "BRV" | "BPV" | "JV" | "CV" | "PCV" | "RV";

export interface VoucherLine {
  account: string; // account code
  debit: number;
  credit: number;
}

export interface Voucher {
  id: string;
  voucherNo: string; // BRV-2026-0874
  type: VoucherType;
  date: string;
  narration: string;
  lines: VoucherLine[];
  memberId?: string;
  invoiceId?: string;
  source: string; // "Membership", "Services", "Bank import", "Manual"
  status: "Prepared" | "Checked" | "Approved" | "Posted" | "Reversed";
  preparedBy: string;
  approvedBy?: string;
  mode?: "Online (card)" | "1Link" | "JazzCash" | "Easypaisa" | "Bank deposit" | "Cheque" | "Cash";
}

export interface Account {
  code: string;
  name: string;
  group: "Assets" | "Liabilities" | "Funds" | "Income" | "Expenditure";
}

export type ServiceType =
  | "Visa recommendation letter"
  | "Certificate of Origin"
  | "Document attestation"
  | "Membership verification letter";

export type ServiceStatus =
  | "Draft"
  | "Submitted"
  | "Payment pending"
  | "Under review"
  | "Approved"
  | "Issued"
  | "Rejected";

export interface Traveller {
  name: string;
  designation: string;
  passportNo: string;
  passportExpiry: string;
}

export interface ServiceRequest {
  id: string;
  requestNo: string; // VL/2026/0087
  type: ServiceType;
  memberId: string;
  status: ServiceStatus;
  createdAt: string; // ISO datetime
  channel: "Portal" | "WhatsApp" | "Counter";
  country?: string;
  purpose?: string;
  travelDates?: string;
  travellers?: Traveller[];
  fee: number;
  invoiceId?: string;
  approvedBy?: string;
  issuedAt?: string;
  rejectedReason?: string;
}

export type ApprovalKind =
  | "Service request"
  | "New membership"
  | "Change request"
  | "Document review"
  | "Voucher"
  | "Fee waiver"
  | "Status change";

export interface Approval {
  id: string;
  kind: ApprovalKind;
  title: string;
  memberId?: string;
  refId?: string; // ServiceRequest id, Voucher id, …
  amount?: number;
  submittedAt: string;
  submittedBy: string;
  level: "Secretary General" | "President" | "Two-officer";
  status: "Pending" | "Approved" | "Rejected";
  /** officers who have signed so far (two-officer items need two distinct signers) */
  signedBy?: string[];
  decidedAt?: string;
  note?: string;
  targetStatus?: MemberStatus;
}

export type HistoryArea =
  | "Membership"
  | "Elections"
  | "Offices"
  | "Committees"
  | "Services"
  | "Events"
  | "Finance"
  | "Correspondence";

export interface HistoryEvent {
  id: string;
  memberId: string;
  date: string;
  area: HistoryArea;
  text: string;
  ref?: string;
}

export interface Committee {
  id: string;
  name: string;
  type: "Standing" | "Departmental";
  chairId?: string;
  memberIds: string[];
  seats: number;
}

export interface ElectionResult {
  memberId: string;
  post: string;
  votes: number;
  rank: number;
  outcome: "Won" | "Lost" | "Elected unopposed";
}

export interface Election {
  id: string;
  term: string; // "2025–26"
  pollingDate: string;
  turnoutPct: number;
  voters: number;
  results: ElectionResult[];
}

export interface DiaryEntry {
  id: string;
  diaryNo: string; // CH/IN/2026/000457
  direction: "Inward" | "Outward";
  date: string;
  party: string;
  subject: string;
  markedTo: string;
  status: "Received" | "Marked" | "Under process" | "Replied" | "Filed" | "Dispatched";
  memberId?: string;
}

export interface AuditEntry {
  id: string;
  at: string; // ISO datetime
  user: string;
  action: string;
  record: string;
  detail?: string;
}

export interface Staff {
  id: string;
  name: string;
  role: string;
}

export interface WaMessage {
  id: string;
  at: string; // ISO datetime
  from: "member" | "chamber";
  text: string;
  /** chamber messages: who sent it */
  via?: "AI Munshi" | "Staff" | "Broadcast";
  /** a document or payment link attached to the message */
  attachment?: { kind: "letter" | "payment" | "invoice"; label: string; refId?: string };
  status?: "sent" | "delivered" | "read";
}

export interface WaThread {
  id: string;
  memberId: string;
  phone: string; // the authorized representative's registered mobile
  messages: WaMessage[];
  /** what the bot is waiting for from the member */
  awaiting?: "country";
}

export interface Db {
  today: string;
  members: Member[];
  invoices: Invoice[];
  vouchers: Voucher[];
  accounts: Account[];
  services: ServiceRequest[];
  approvals: Approval[];
  history: HistoryEvent[];
  committees: Committee[];
  elections: Election[];
  diary: DiaryEntry[];
  audit: AuditEntry[];
  staff: Staff[];
  wa: WaThread[];
}
