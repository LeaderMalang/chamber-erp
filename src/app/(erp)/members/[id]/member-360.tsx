"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, Lock, ShieldCheck } from "lucide-react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Chip,
  Empty,
  KV,
  Modal,
  Notice,
  RecordLink,
  StatTile,
  StatusBadge,
  TableWrap,
  Tabs,
  inputCls,
} from "@/components/ui";
import { RecordPaymentModal } from "@/components/record-payment";
import { useStore } from "@/lib/store";
import {
  daysBetween,
  memberApprovals,
  memberById,
  memberLedger,
  memberRoles,
  memberServices,
  openInvoices,
  outstandingFor,
} from "@/lib/data/queries";
import { requestStatusChange } from "@/lib/data/actions";
import type { HistoryArea, Invoice, Voucher } from "@/lib/data/types";
import { refHref } from "@/lib/links";
import { date, rs } from "@/lib/format";

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "history", label: "Lifetime history" },
  { id: "accounts", label: "Accounts" },
  { id: "services", label: "Services" },
  { id: "governance", label: "Elections & committees" },
] as const;
type TabId = (typeof TABS)[number]["id"];

const AREAS: HistoryArea[] = ["Membership", "Finance", "Services", "Elections", "Offices", "Committees", "Events", "Correspondence"];

export function Member360() {
  const { id } = useParams<{ id: string }>();
  const { db, update } = useStore();
  const [tab, setTab] = useState<TabId>("overview");
  const [area, setArea] = useState<HistoryArea | "All">("All");
  const [paying, setPaying] = useState<Invoice | null>(null);
  const [posted, setPosted] = useState<Voucher | null>(null);
  const [statusDlg, setStatusDlg] = useState(false);
  const [requested, setRequested] = useState<string | null>(null);

  const m = memberById(db, id);
  if (!m) {
    return (
      <Card>
        <Empty>
          No member with id {id}. <RecordLink href="/members">Back to members</RecordLink>
        </Empty>
      </Card>
    );
  }

  const history = db.history.filter((h) => h.memberId === m.id);
  const shown = history.filter((h) => area === "All" || h.area === area);
  const ledger = memberLedger(db, m.id);
  const open = openInvoices(db, m.id);
  const due = outstandingFor(db, m.id);
  const services = memberServices(db, m.id);
  const roles = memberRoles(db, m.id);
  const approvals = memberApprovals(db, m.id).filter((a) => a.status === "Pending");
  const years = Math.max(0, Math.floor(daysBetween(m.joinDate, db.today) / 365.25));
  const cnicDays = daysBetween(db.today, m.rep.cnicExpiry);
  const servicesThisYear = services.filter((s) => s.createdAt.slice(0, 4) === db.today.slice(0, 4) && s.status === "Issued").length;

  // group history by year, newest first
  const byYear = new Map<string, typeof shown>();
  for (const h of shown) {
    const y = h.date.slice(0, 4);
    byYear.set(y, [...(byYear.get(y) ?? []), h]);
  }

  return (
    <>
      <Link href="/members" className="mb-3 inline-flex items-center gap-1 text-xs text-muted hover:text-ink">
        <ArrowLeft size={13} /> Members
      </Link>

      {posted && (
        <Notice onClose={() => setPosted(null)}>
          Payment recorded. Voucher <RecordLink href={`/accounts/vouchers/${posted.id}`}>{posted.voucherNo}</RecordLink> was posted
          automatically ({rs(posted.lines[0].debit)}), the invoice is marked paid and the history below is updated.
        </Notice>
      )}
      {requested && (
        <Notice tone="info" onClose={() => setRequested(null)}>
          {requested} Nothing changes until it is approved. See <RecordLink href="/approvals">Approvals</RecordLink>.
        </Notice>
      )}

      <Card className="p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <Avatar name={m.firmName} hue={m.photoHue} size={56} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold tracking-tight text-ink">{m.firmName}</h1>
              <StatusBadge status={m.status} />
              <Badge tone="brand">{m.memberClass}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted">
              {m.memberNo} · {m.sector} · {m.city} · member since {date(m.joinDate)}
              {years > 0 ? ` (${years} year${years === 1 ? "" : "s"})` : ""}
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-muted">
              <Lock size={12} /> No record is ever deleted. Suspension and cancellation need approval and keep the full history.
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {open.length > 0 && <Button onClick={() => setPaying(open[0])}>Record payment</Button>}
            {m.status !== "Cancelled" && m.status !== "Applied" && (
              <Button variant="secondary" onClick={() => setStatusDlg(true)}>
                Change status…
              </Button>
            )}
          </div>
        </div>
      </Card>

      <div className="mt-4 grid grid-cols-2 gap-3 *:min-w-0 lg:grid-cols-4">
        <StatTile label="Outstanding" value={due > 0 ? rs(due) : "Nil"} tone={due > 0 ? "bad" : "ok"} hint={`${open.length} open invoice${open.length === 1 ? "" : "s"}`} />
        <StatTile label="Valid until" value={date(m.expiryDate)} tone={m.expiryDate >= `${db.today.slice(0, 4)}-12-31` ? "ok" : "warn"} hint={m.status} />
        <StatTile label="Services this year" value={servicesThisYear} hint={`${services.length} on record`} />
        <StatTile label="Roles held" value={roles.committees.length + roles.elections.filter((e) => e.result.outcome === "Won").length} hint="Offices and committees" />
      </div>

      <div className="mt-6">
        <Tabs
          tabs={TABS.map((t) => ({ ...t, label: t.id === "history" ? `${t.label} · ${history.length}` : t.id === "services" ? `${t.label} · ${services.length}` : t.label }))}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div className="mt-4">
        {tab === "overview" && (
          <div className="grid grid-cols-1 gap-4 *:min-w-0 xl:grid-cols-2">
            <Card>
              <CardHeader title="Firm profile" />
              <div className="p-5">
                <KV
                  items={[
                    ["Business type", m.businessType],
                    ["Nature", m.nature],
                    ["Sector", m.sector],
                    ["NTN", m.ntn],
                    ["Email", m.email],
                    ["Employees", m.employees.toLocaleString("en-PK")],
                    ["Export markets", m.exportMarkets.length ? m.exportMarkets.join(", ") : "—"],
                    ["Membership valid until", date(m.expiryDate)],
                  ]}
                />
              </div>
            </Card>
            <Card>
              <CardHeader title="Authorized representative" sub="Firm gender follows the authorized representative (SRS 2.2)" />
              <div className="p-5">
                <KV
                  items={[
                    ["Name", `${m.rep.name} (${m.rep.designation})`],
                    ["Father's name", m.rep.fatherName],
                    ["Gender", m.rep.gender],
                    ["CNIC", m.rep.cnic],
                    [
                      "CNIC expiry",
                      <span key="c" className="inline-flex items-center gap-2">
                        {date(m.rep.cnicExpiry)}
                        {cnicDays < 0 ? <Badge tone="bad">expired {-cnicDays}d ago</Badge> : cnicDays <= 30 ? <Badge tone="warn">in {cnicDays}d</Badge> : null}
                      </span>,
                    ],
                    ["Mobile", m.rep.mobile],
                  ]}
                />
                {m.partners.length > 0 && (
                  <>
                    <p className="mb-2 mt-5 text-xs font-medium uppercase tracking-wide text-muted">Partners / directors</p>
                    {m.partners.map((p) => (
                      <p key={p.cnic} className="text-sm">
                        {p.name} <span className="text-muted">· {p.designation} · CNIC {p.cnic}</span>
                      </p>
                    ))}
                  </>
                )}
              </div>
            </Card>
            {approvals.length > 0 && (
              <Card className="xl:col-span-2">
                <CardHeader title="Pending for this member" />
                <ul className="divide-y divide-line">
                  {approvals.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <span className="min-w-0 truncate">{a.title}</span>
                      <RecordLink href={a.kind === "Service request" && a.refId ? `/services/${a.refId}` : "/approvals"}>Open</RecordLink>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </div>
        )}

        {tab === "history" && (
          <Card>
            <div className="flex gap-2 overflow-x-auto border-b border-line px-5 py-3">
              <Chip active={area === "All"} onClick={() => setArea("All")}>
                All · {history.length}
              </Chip>
              {AREAS.filter((a) => history.some((h) => h.area === a)).map((a) => (
                <Chip key={a} active={area === a} onClick={() => setArea(a)}>
                  {a} · {history.filter((h) => h.area === a).length}
                </Chip>
              ))}
            </div>
            {shown.length === 0 ? (
              <Empty>Nothing recorded in this area.</Empty>
            ) : (
              <div className="px-5 py-4">
                {[...byYear.entries()].map(([y, items]) => (
                  <div key={y} className="relative pb-4 pl-16">
                    <span className="absolute left-0 top-0 text-sm font-semibold text-ink">{y}</span>
                    <ol className="space-y-3 border-l border-line pl-4">
                      {items.map((h) => {
                        const href = refHref(db, h.ref);
                        return (
                          <li key={h.id} className="relative text-sm">
                            <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-brand ring-4 ring-surface" />
                            <p className="text-ink">{h.text}</p>
                            <p className="mt-0.5 text-xs text-muted">
                              {date(h.date)} · {h.area}
                              {h.ref && (
                                <>
                                  {" · "}
                                  {href ? <RecordLink href={href}>{h.ref}</RecordLink> : h.ref}
                                </>
                              )}
                            </p>
                          </li>
                        );
                      })}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        {tab === "accounts" && (
          <div className="space-y-4">
            <Card>
              <CardHeader title="Open invoices" sub={due > 0 ? `${rs(due)} outstanding` : "Nothing outstanding"} />
              {open.length === 0 ? (
                <Empty>All invoices are paid.</Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {open.map((i) => (
                    <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-ink">
                          {i.head}
                          {i.ref ? ` — ${i.ref}` : ""}
                        </p>
                        <p className="text-xs text-muted">
                          {i.invoiceNo} · issued {date(i.issueDate)} · due {date(i.dueDate)}
                        </p>
                      </div>
                      <span className="tabular-nums font-medium">{rs(i.amount - i.paid)}</span>
                      <Button size="sm" onClick={() => setPaying(i)}>
                        Record payment
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <CardHeader title="Member ledger" sub="Invoices (debit) and receipts (credit) with running balance" />
              <TableWrap>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Document</th>
                    <th>Particulars</th>
                    <th className="text-right">Debit</th>
                    <th className="text-right">Credit</th>
                    <th className="text-right">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {[...ledger].reverse().map((r, k) => {
                    const href = refHref(db, r.doc);
                    return (
                      <tr key={k}>
                        <td className="whitespace-nowrap">{date(r.date)}</td>
                        <td className="whitespace-nowrap">{href ? <RecordLink href={href}>{r.doc}</RecordLink> : r.doc}</td>
                        <td className="text-muted">{r.text}</td>
                        <td className="text-right tabular-nums">{r.debit ? rs(r.debit) : ""}</td>
                        <td className="text-right tabular-nums">{r.credit ? rs(r.credit) : ""}</td>
                        <td className={"text-right tabular-nums " + (r.balance > 0 ? "text-bad" : "")}>{rs(r.balance)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </TableWrap>
            </Card>
          </div>
        )}

        {tab === "services" && (
          <Card>
            {services.length === 0 ? (
              <Empty>No service requests yet.</Empty>
            ) : (
              <TableWrap>
                <thead>
                  <tr>
                    <th>Request</th>
                    <th>Type</th>
                    <th>For</th>
                    <th>Channel</th>
                    <th>Date</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {services.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <RecordLink href={`/services/${s.id}`}>{s.requestNo}</RecordLink>
                      </td>
                      <td>{s.type}</td>
                      <td>{s.country ?? "—"}</td>
                      <td>{s.channel}</td>
                      <td className="whitespace-nowrap">{date(s.createdAt)}</td>
                      <td>
                        <Badge tone={s.status === "Issued" ? "ok" : s.status === "Rejected" ? "bad" : "warn"}>{s.status}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </TableWrap>
            )}
          </Card>
        )}

        {tab === "governance" && (
          <div className="grid grid-cols-1 gap-4 *:min-w-0 xl:grid-cols-2">
            <Card>
              <CardHeader title="Elections" />
              {roles.elections.length === 0 ? (
                <Empty>Has not contested an election.</Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {roles.elections.map(({ election, result }) => (
                    <li key={election.id + result.post} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <div>
                        <p className="font-medium text-ink">
                          {result.post} · {election.term}
                        </p>
                        <p className="text-xs text-muted">
                          Polling {date(election.pollingDate)} · {result.votes} votes · rank {result.rank}
                        </p>
                      </div>
                      <Badge tone={result.outcome === "Lost" ? "neutral" : "ok"}>{result.outcome}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
            <Card>
              <CardHeader title="Committees" />
              {roles.committees.length === 0 ? (
                <Empty>Not on any committee.</Empty>
              ) : (
                <ul className="divide-y divide-line">
                  {roles.committees.map(({ committee, chair }) => (
                    <li key={committee.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                      <span>{committee.name}</span>
                      <Badge tone={chair ? "brand" : "neutral"}>{chair ? "Convener" : "Member"}</Badge>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        )}
      </div>

      <RecordPaymentModal
        invoice={paying}
        onClose={() => setPaying(null)}
        onDone={(v) => {
          setPaying(null);
          setPosted(v);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />

      <StatusChangeDialog
        open={statusDlg}
        onClose={() => setStatusDlg(false)}
        onSubmit={(to, reason) => {
          update((d) => requestStatusChange(d, m.id, to, reason));
          setStatusDlg(false);
          setRequested(
            to === "Cancelled"
              ? "Cancellation request sent. It needs two officers: you have signed, the President must sign second."
              : "Suspension request sent to the President for approval.",
          );
          window.scrollTo({ top: 0, behavior: "smooth" });
        }}
      />
    </>
  );
}

function StatusChangeDialog({ open, onClose, onSubmit }: { open: boolean; onClose: () => void; onSubmit: (to: "Suspended" | "Cancelled", reason: string) => void }) {
  const [to, setTo] = useState<"Suspended" | "Cancelled">("Suspended");
  const [reason, setReason] = useState("");
  return (
    <Modal open={open} onClose={onClose} title="Request a status change">
      <div className="space-y-3 text-sm">
        <p className="flex items-start gap-2 rounded-lg bg-canvas p-3 text-xs text-muted">
          <ShieldCheck size={15} className="mt-0.5 shrink-0 text-brand" />
          Status changes are requests. Suspension needs the President; cancellation needs two officers. The record and its history are kept either way.
        </p>
        <label className="block text-xs font-medium text-muted">
          Change to
          <select value={to} onChange={(e) => setTo(e.target.value as "Suspended" | "Cancelled")} className={inputCls + " mt-1"}>
            <option>Suspended</option>
            <option>Cancelled</option>
          </select>
        </label>
        <label className="block text-xs font-medium text-muted">
          Reason
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. dues outstanding for two years" className={inputCls + " mt-1"} />
        </label>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!reason.trim()} onClick={() => onSubmit(to, reason.trim())}>
            Send for approval
          </Button>
        </div>
      </div>
    </Modal>
  );
}
