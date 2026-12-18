"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ArrowLeft, CheckCircle2, Printer, QrCode, Undo2 } from "lucide-react";
import { Badge, Button, Card, CardHeader, Empty, KV, Modal, Notice, RecordLink, inputCls } from "@/components/ui";
import { ServiceDocument } from "@/components/service-document";
import { useStore } from "@/lib/store";
import { daysBetween, invoiceById, memberById, verifyCode, voucherForInvoice } from "@/lib/data/queries";
import { issueService, rejectService } from "@/lib/data/actions";
import { date, rs } from "@/lib/format";
import { statusTone } from "../services-view";

export function ServiceDetail() {
  const { id } = useParams<{ id: string }>();
  const { db, update } = useStore();
  const [justIssued, setJustIssued] = useState(false);
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState("");

  const r = db.services.find((s) => s.id === id);
  if (!r) {
    return (
      <Card>
        <Empty>
          No request with id {id}. <RecordLink href="/services">Back to services</RecordLink>
        </Empty>
      </Card>
    );
  }
  const m = memberById(db, r.memberId)!;
  const inv = invoiceById(db, r.invoiceId);
  const v = voucherForInvoice(db, r.invoiceId);
  const approval = db.approvals.find((a) => a.refId === r.id);
  const reviewable = r.status === "Under review";
  const memberOk = m.status === "Active" || m.status === "Due for renewal";

  return (
    <>
      <Link href="/services" className="mb-3 inline-flex items-center gap-1 text-xs text-muted hover:text-ink print:hidden">
        <ArrowLeft size={13} /> Services
      </Link>

      {justIssued && (
        <Notice onClose={() => setJustIssued(false)}>
          Approved and issued. {r.requestNo} is now valid and carries QR code <b>{verifyCode(r)}</b>. The member&apos;s lifetime history and the
          audit log are updated. <RecordLink href={`/verify?c=${verifyCode(r)}`}>Check it on the public verify page</RecordLink>.
        </Notice>
      )}

      <div className="mb-5 flex flex-wrap items-end justify-between gap-3 print:hidden">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-ink">{r.requestNo}</h1>
            <Badge tone={statusTone(r.status)}>{r.status}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted">
            {r.type}
            {r.country ? ` — ${r.country}` : ""} · received {date(r.createdAt)} via {r.channel}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {reviewable && (
            <>
              <Button variant="secondary" onClick={() => setReturning(true)}>
                <Undo2 size={15} /> Return
              </Button>
              <Button
                onClick={() => {
                  update((d) => {
                    issueService(d, r.id);
                  });
                  setJustIssued(true);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
              >
                <CheckCircle2 size={15} /> Approve and issue
              </Button>
            </>
          )}
          {r.status === "Issued" && (
            <>
              <Link
                href={`/verify?c=${verifyCode(r)}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg px-4 text-sm font-medium text-ink ring-1 ring-inset ring-line hover:bg-canvas"
              >
                <QrCode size={15} /> Verify
              </Link>
              <Button variant="secondary" onClick={() => window.print()}>
                <Printer size={15} /> Print
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[minmax(0,380px)_1fr]">
        <div className="space-y-4 print:hidden">
          <Card>
            <CardHeader title="Checks before approval" sub="Done automatically when the request came in" />
            <ul className="space-y-2 p-5 text-sm">
              <Check ok={memberOk} text={`Member in good standing (${m.status})`} />
              <Check ok={!!v} text={v ? `Fee ${rs(r.fee)} received` : `Fee ${rs(r.fee)} not yet received`} />
              {r.travellers && (
                <Check
                  ok={r.travellers.every((t) => daysBetween(db.today, t.passportExpiry) >= 180)}
                  text={
                    r.travellers.every((t) => daysBetween(db.today, t.passportExpiry) >= 180)
                      ? `${r.travellers.length} passport${r.travellers.length > 1 ? "s" : ""} valid for 6+ months`
                      : "A passport expires within 6 months"
                  }
                />
              )}
              <Check ok={m.rep.cnicExpiry >= db.today} text={m.rep.cnicExpiry >= db.today ? "Representative's CNIC valid" : "Representative's CNIC has expired"} />
            </ul>
          </Card>

          <Card>
            <CardHeader title="Member" />
            <div className="p-5">
              <KV
                items={[
                  ["Firm", <RecordLink key="m" href={`/members/${m.id}`}>{m.firmName}</RecordLink>],
                  ["Membership no.", m.memberNo],
                  ["Class", m.memberClass],
                  ["Valid until", date(m.expiryDate)],
                ]}
              />
            </div>
          </Card>

          <Card>
            <CardHeader title="Payment" sub="Posted to the ledger without manual entry" />
            <div className="p-5">
              <KV
                items={[
                  ["Fee", rs(r.fee)],
                  ["Invoice", inv ? `${inv.invoiceNo} (${inv.status})` : "—"],
                  ["Receipt voucher", v ? <RecordLink key="v" href={`/accounts/vouchers/${v.id}`}>{v.voucherNo}</RecordLink> : "Not paid"],
                  ["Paid by", v?.mode ?? "—"],
                ]}
              />
            </div>
          </Card>

          {r.travellers && (
            <Card>
              <CardHeader title="Travellers" />
              <ul className="divide-y divide-line text-sm">
                {r.travellers.map((t) => (
                  <li key={t.passportNo} className="px-5 py-2.5">
                    <p className="font-medium text-ink">{t.name}</p>
                    <p className="text-xs text-muted">
                      {t.designation} · passport {t.passportNo} · expires {date(t.passportExpiry)}
                    </p>
                  </li>
                ))}
              </ul>
            </Card>
          )}

          <Card>
            <CardHeader title="Trail" />
            <ol className="space-y-2 p-5 text-sm">
              <li>
                <span className="text-muted">{date(r.createdAt)} ·</span> Received via {r.channel}
              </li>
              {v && (
                <li>
                  <span className="text-muted">{date(v.date)} ·</span> Fee received, {v.voucherNo} auto-posted
                </li>
              )}
              {approval && (
                <li>
                  <span className="text-muted">{date(approval.submittedAt)} ·</span> Reviewed by {approval.submittedBy}, sent to Secretary General
                </li>
              )}
              {r.issuedAt && (
                <li>
                  <span className="text-muted">{date(r.issuedAt)} ·</span> Approved and issued by {r.approvedBy}
                </li>
              )}
              {r.status === "Rejected" && <li className="text-bad">Returned: {r.rejectedReason}</li>}
            </ol>
          </Card>
        </div>

        <div>
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted print:hidden">{r.status === "Issued" ? "Issued document" : "Preview"}</p>
          <ServiceDocument req={r} member={m} />
        </div>
      </div>

      <Modal open={returning} onClose={() => setReturning(false)} title={`Return ${r.requestNo}`}>
        <label className="block text-xs font-medium text-muted">
          Reason (sent to the member)
          <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. passport copy unclear, please re-upload" className={inputCls + " mt-1"} />
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setReturning(false)}>
            Cancel
          </Button>
          <Button
            disabled={!reason.trim()}
            onClick={() => {
              update((d) => rejectService(d, r.id, reason.trim()));
              setReturning(false);
            }}
          >
            Return request
          </Button>
        </div>
      </Modal>
    </>
  );
}

function Check({ ok, text }: { ok: boolean; text: string }) {
  return (
    <li className="flex items-start gap-2">
      <span className={"mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white " + (ok ? "bg-ok" : "bg-bad")}>{ok ? "✓" : "!"}</span>
      <span className={ok ? "text-ink" : "text-bad"}>{text}</span>
    </li>
  );
}
