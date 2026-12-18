"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Search } from "lucide-react";
import { Badge, Card, CardHeader, Chip, PageHeader, StatTile, TableWrap, Tabs, inputCls } from "@/components/ui";
import { useDb } from "@/lib/store";
import { collections, incomeByAccount, monthRange, trialBalance } from "@/lib/data/queries";
import { FISCAL_YEAR_START } from "@/lib/data/config";
import type { VoucherType } from "@/lib/data/types";
import { date, rs, rsShort } from "@/lib/format";

const TABS = [
  { id: "vouchers", label: "Vouchers" },
  { id: "income", label: "Income this year" },
  { id: "tb", label: "Trial balance" },
] as const;

export default function AccountsPage() {
  const db = useDb();
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("vouchers");
  const [type, setType] = useState<VoucherType | "All">("All");
  const [q, setQ] = useState("");

  const month = monthRange(db.today);
  const thisMonth = collections(db, month.from, month.to);
  const fyIncome = incomeByAccount(db, FISCAL_YEAR_START, db.today);
  const fyTotal = fyIncome.reduce((s, r) => s + r.amount, 0);
  const tb = trialBalance(db, FISCAL_YEAR_START, db.today);
  const tbDr = tb.reduce((s, r) => s + r.debit, 0);
  const tbCr = tb.reduce((s, r) => s + r.credit, 0);
  const auto = db.vouchers.filter((v) => v.date >= FISCAL_YEAR_START && v.invoiceId).length;
  const fyCount = db.vouchers.filter((v) => v.date >= FISCAL_YEAR_START).length;

  const s = q.trim().toLowerCase();
  const types = [...new Set(db.vouchers.map((v) => v.type))];
  const rows = db.vouchers
    .filter((v) => type === "All" || v.type === type)
    .filter((v) => !s || v.voucherNo.toLowerCase().includes(s) || v.narration.toLowerCase().includes(s))
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.voucherNo < b.voucherNo ? 1 : -1));

  return (
    <>
      <PageHeader title="Accounts" sub={`Fiscal year ${FISCAL_YEAR_START.slice(0, 4)}–${Number(FISCAL_YEAR_START.slice(2, 4)) + 1} · double entry · posted vouchers are never edited, only reversed`} />

      <div className="grid grid-cols-2 gap-3 *:min-w-0 lg:grid-cols-4">
        <StatTile label="Received this month" value={rsShort(thisMonth.total)} hint={`${thisMonth.count} receipts`} tone="ok" />
        <StatTile label="Income this fiscal year" value={rsShort(fyTotal)} hint={`since ${date(FISCAL_YEAR_START)}`} />
        <StatTile label="Posted automatically" value={`${fyCount ? Math.round((auto / fyCount) * 100) : 0}%`} hint={`${auto} of ${fyCount} vouchers came from an invoice; the rest were entered by staff`} tone="ok" />
        <StatTile label="Trial balance" value={tbDr === tbCr ? "Balanced" : "Out by " + rs(Math.abs(tbDr - tbCr))} hint={`Dr ${rsShort(tbDr)} = Cr ${rsShort(tbCr)}`} tone={tbDr === tbCr ? "ok" : "bad"} />
      </div>

      <div className="mt-6">
        <Tabs tabs={TABS} value={tab} onChange={setTab} />
      </div>

      {tab === "vouchers" && (
        <Card className="mt-4">
          <div className="space-y-3 border-b border-line p-4">
            <label className="relative block">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Voucher no., firm, invoice no." className={inputCls + " pl-9"} aria-label="Search vouchers" />
            </label>
            <div className="flex gap-2 overflow-x-auto pb-1">
              <Chip active={type === "All"} onClick={() => setType("All")}>
                All · {db.vouchers.length}
              </Chip>
              {types.map((t) => (
                <Chip key={t} active={type === t} onClick={() => setType(t)}>
                  {t} · {db.vouchers.filter((v) => v.type === t).length}
                </Chip>
              ))}
            </div>
          </div>
          <TableWrap>
            <thead>
              <tr>
                <th>Voucher</th>
                <th>Date</th>
                <th>Narration</th>
                <th>Source</th>
                <th className="text-right">Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 100).map((v) => (
                <tr key={v.id} onClick={() => router.push(`/accounts/vouchers/${v.id}`)} className="cursor-pointer hover:bg-canvas/70">
                  <td className="whitespace-nowrap font-medium text-brand">{v.voucherNo}</td>
                  <td className="whitespace-nowrap">{date(v.date)}</td>
                  <td className="max-w-[360px] truncate text-muted">{v.narration}</td>
                  <td>{v.source}</td>
                  <td className="text-right tabular-nums">{rs(v.lines.reduce((t, l) => t + l.debit, 0))}</td>
                  <td>
                    <Badge tone={v.status === "Posted" ? "ok" : v.status === "Reversed" ? "neutral" : "warn"}>{v.status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </TableWrap>
          {rows.length > 100 && <p className="border-t border-line px-5 py-3 text-xs text-muted">Showing the latest 100 of {rows.length}.</p>}
        </Card>
      )}

      {tab === "income" && (
        <Card className="mt-4">
          <CardHeader title="Income by head" sub={`${date(FISCAL_YEAR_START)} to ${date(db.today)}, from posted vouchers`} />
          <ul className="divide-y divide-line">
            {fyIncome.map((r) => (
              <li key={r.code} className="px-5 py-3">
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span>
                    <span className="mr-2 font-mono text-xs text-muted">{r.code}</span>
                    {r.name}
                  </span>
                  <span className="tabular-nums font-medium">{rs(r.amount)}</span>
                </div>
                <div className="mt-1.5 h-1.5 rounded-full bg-canvas">
                  <div className="h-1.5 rounded-full bg-brand" style={{ width: `${(r.amount / (fyIncome[0]?.amount || 1)) * 100}%` }} />
                </div>
              </li>
            ))}
            <li className="flex justify-between px-5 py-3 text-sm font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{rs(fyTotal)}</span>
            </li>
          </ul>
        </Card>
      )}

      {tab === "tb" && (
        <Card className="mt-4">
          <CardHeader
            title="Trial balance"
            sub={`Movements ${date(FISCAL_YEAR_START)} to ${date(db.today)}`}
            action={
              tbDr === tbCr ? (
                <Badge tone="ok">
                  <CheckCircle2 size={12} /> Debits equal credits
                </Badge>
              ) : (
                <Badge tone="bad">Out of balance</Badge>
              )
            }
          />
          <TableWrap>
            <thead>
              <tr>
                <th>Code</th>
                <th>Account</th>
                <th>Group</th>
                <th className="text-right">Debit</th>
                <th className="text-right">Credit</th>
              </tr>
            </thead>
            <tbody>
              {tb.map((r) => (
                <tr key={r.code}>
                  <td className="font-mono text-xs text-muted">{r.code}</td>
                  <td>{r.name}</td>
                  <td className="text-muted">{r.group}</td>
                  <td className="text-right tabular-nums">{r.debit ? rs(r.debit) : ""}</td>
                  <td className="text-right tabular-nums">{r.credit ? rs(r.credit) : ""}</td>
                </tr>
              ))}
              <tr className="font-semibold">
                <td />
                <td>Total</td>
                <td />
                <td className="text-right tabular-nums">{rs(tbDr)}</td>
                <td className="text-right tabular-nums">{rs(tbCr)}</td>
              </tr>
            </tbody>
          </TableWrap>
        </Card>
      )}
    </>
  );
}
