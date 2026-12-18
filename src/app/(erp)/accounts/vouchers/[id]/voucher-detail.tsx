"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Lock } from "lucide-react";
import { Badge, Card, CardHeader, Empty, KV, RecordLink, TableWrap } from "@/components/ui";
import { useDb } from "@/lib/store";
import { accountName, invoiceById, memberById } from "@/lib/data/queries";
import { date, rs } from "@/lib/format";

const TYPE_NAME: Record<string, string> = {
  BRV: "Bank receipt voucher",
  CRV: "Cash receipt voucher",
  BPV: "Bank payment voucher",
  CPV: "Cash payment voucher",
  JV: "Journal voucher",
  CV: "Contra voucher",
  PCV: "Petty cash voucher",
  RV: "Reversal voucher",
};

export function VoucherDetail() {
  const { id } = useParams<{ id: string }>();
  const db = useDb();
  const v = db.vouchers.find((x) => x.id === id);
  if (!v) {
    return (
      <Card>
        <Empty>
          No voucher with id {id}. <RecordLink href="/accounts">Back to accounts</RecordLink>
        </Empty>
      </Card>
    );
  }
  const m = v.memberId ? memberById(db, v.memberId) : undefined;
  const inv = invoiceById(db, v.invoiceId);
  const svc = inv?.ref ? db.services.find((s) => s.requestNo === inv.ref) : undefined;
  const dr = v.lines.reduce((s, l) => s + l.debit, 0);
  const cr = v.lines.reduce((s, l) => s + l.credit, 0);

  return (
    <>
      <Link href="/accounts" className="mb-3 inline-flex items-center gap-1 text-xs text-muted hover:text-ink">
        <ArrowLeft size={13} /> Accounts
      </Link>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <h1 className="text-xl font-semibold tracking-tight text-ink">{v.voucherNo}</h1>
        <Badge tone={v.status === "Posted" ? "ok" : "warn"}>{v.status}</Badge>
        <span className="text-sm text-muted">
          {TYPE_NAME[v.type] ?? v.type} · {date(v.date)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader
            title="Entries"
            sub={v.narration}
            action={
              dr === cr ? (
                <Badge tone="ok">
                  <CheckCircle2 size={12} /> Balanced
                </Badge>
              ) : (
                <Badge tone="bad">Unbalanced</Badge>
              )
            }
          />
          <TableWrap>
            <thead>
              <tr>
                <th>Code</th>
                <th>Account</th>
                <th className="text-right">Debit</th>
                <th className="text-right">Credit</th>
              </tr>
            </thead>
            <tbody>
              {v.lines.map((l, k) => (
                <tr key={k}>
                  <td className="font-mono text-xs text-muted">{l.account}</td>
                  <td className={l.credit ? "!pl-10" : ""}>{accountName(db, l.account)}</td>
                  <td className="text-right tabular-nums">{l.debit ? rs(l.debit) : ""}</td>
                  <td className="text-right tabular-nums">{l.credit ? rs(l.credit) : ""}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td />
                <td>Total</td>
                <td className="text-right tabular-nums">{rs(dr)}</td>
                <td className="text-right tabular-nums">{rs(cr)}</td>
              </tr>
            </tbody>
          </TableWrap>
          <p className="flex items-center gap-1.5 border-t border-line px-5 py-3 text-xs text-muted">
            <Lock size={12} /> Posted vouchers cannot be edited or deleted. A mistake is corrected with a reversal voucher, so both stay on record.
          </p>
        </Card>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Where this came from" />
            <div className="p-5">
              <KV
                items={[
                  ["Source", v.source],
                  ["Member", m ? <RecordLink key="m" href={`/members/${m.id}`}>{m.firmName}</RecordLink> : "—"],
                  ["Invoice", inv ? `${inv.invoiceNo} · ${inv.head}` : "—"],
                  ...(svc ? [["Service request", <RecordLink key="s" href={`/services/${svc.id}`}>{svc.requestNo}</RecordLink>] as [string, React.ReactNode]] : []),
                  ["Received by", v.mode ?? "—"],
                ]}
              />
            </div>
          </Card>
          <Card>
            <CardHeader title="Workflow" />
            <div className="p-5">
              <KV
                items={[
                  ["Prepared by", v.preparedBy],
                  ["Approved by", v.approvedBy ?? "—"],
                  ["Status", v.status],
                ]}
              />
            </div>
          </Card>
        </div>
      </div>
    </>
  );
}
