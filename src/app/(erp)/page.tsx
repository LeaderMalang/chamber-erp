"use client";

import Link from "next/link";
import { AlertTriangle, ArrowRight, CalendarClock, CheckCircle2, IdCard, MessageCircle } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, StatTile } from "@/components/ui";
import { useDb } from "@/lib/store";
import {
  collections,
  defaulters,
  expiringCnics,
  memberById,
  memberCounts,
  monthRange,
  monthlyCollections,
  pendingApprovals,
  renewalProgress,
} from "@/lib/data/queries";
import { CURRENT_USER } from "@/lib/data/config";
import { date, monthLabel, rs, rsShort } from "@/lib/format";

export default function HomePage() {
  const db = useDb();
  const counts = memberCounts(db);
  const renewal = renewalProgress(db);
  const month = monthRange(db.today);
  const thisMonth = collections(db, month.from, month.to);
  const approvals = pendingApprovals(db);
  const def = defaulters(db);
  const cnics = expiringCnics(db, 30);
  const trend = monthlyCollections(db, 12);
  const max = Math.max(...trend.map((t) => t.total), 1);

  return (
    <>
      <PageHeader
        title={`Good morning, ${CURRENT_USER.name.split(" ")[0]} sahib`}
        sub={`${date(db.today)} · Renewals for ${renewal.year} close in ${renewal.daysLeft} days`}
      />

      <div className="grid grid-cols-2 gap-3 *:min-w-0 lg:grid-cols-4">
        <StatTile label="Members in good standing" value={counts.active + counts.due} hint={`${counts.corporate} Corporate · ${counts.associate} Associate`} href="/members" />
        <StatTile
          label={`Renewals ${renewal.year}`}
          value={`${renewal.pct}%`}
          hint={`${renewal.renewed} of ${renewal.firms} firms · ${rsShort(renewal.collected)} collected`}
          tone={renewal.pct >= 75 ? "ok" : "warn"}
        />
        <StatTile label="Collected this month" value={rsShort(thisMonth.total)} hint={`${thisMonth.count} receipts posted`} tone="ok" href="/accounts" />
        <StatTile label="Defaulters" value={counts.defaulters} hint={`${rsShort(def.reduce((s, d) => s + d.due, 0))} outstanding`} tone="bad" href="/members?status=Defaulter" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Waiting for your approval" sub={`${approvals.length} items · newest first`} action={<Link href="/approvals" className="text-xs font-medium text-brand">Open all →</Link>} />
          <ul className="divide-y divide-line">
            {approvals.map((a) => {
              const m = a.memberId ? memberById(db, a.memberId) : undefined;
              return (
                <li key={a.id}>
                  <Link href={a.kind === "Service request" && a.refId ? `/services/${a.refId}` : "/approvals"} className="flex items-center gap-3 px-5 py-3 hover:bg-canvas/70">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-canvas text-muted">
                    {a.kind === "Service request" ? <CheckCircle2 size={16} /> : a.kind === "Document review" ? <IdCard size={16} /> : <CalendarClock size={16} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{a.title}</p>
                    <p className="text-xs text-muted">
                      {a.kind} · from {a.submittedBy} · {date(a.submittedAt)}
                      {m ? ` · ${m.memberNo}` : ""}
                    </p>
                  </div>
                  {a.amount ? <span className="hidden text-sm text-muted sm:block">{rs(a.amount)}</span> : null}
                  {a.level === "Two-officer" && <Badge tone="warn">2-officer</Badge>}
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="CNICs expiring within 30 days" sub="Authorized representatives" action={<IdCard size={16} className="text-muted" />} />
            <ul className="divide-y divide-line">
              {cnics.slice(0, 6).map(({ member, days }) => (
                <li key={member.id} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                  <span className="truncate">{member.firmName}</span>
                  <Badge tone={days < 0 ? "bad" : "warn"}>{days < 0 ? `expired ${-days}d ago` : `in ${days}d`}</Badge>
                </li>
              ))}
            </ul>
          </Card>

          <Card className="p-5">
            <div className="flex items-start gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#e7f8ee] text-wa-dark">
                <MessageCircle size={18} />
              </span>
              <div>
                <p className="text-sm font-semibold">WhatsApp Desk</p>
                <p className="mt-0.5 text-xs text-muted">Members request letters, check dues and pay — in Urdu or English.</p>
                <Link href="/whatsapp" className="mt-2 inline-flex items-center gap-1 text-xs font-medium text-brand">
                  Open desk <ArrowRight size={12} />
                </Link>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <Card className="mt-6">
        <CardHeader title="Collections — last 12 months" sub="All posted receipts (BRV + CRV)" />
        <div className="flex gap-1.5 px-5 pb-4 pt-6 sm:gap-2">
          {trend.map((t, idx) => (
            <div key={t.month} className="group flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <div className="flex h-36 w-full flex-col justify-end">
                <span className="mb-1 text-center text-[10px] text-muted opacity-0 transition group-hover:opacity-100">{rsShort(t.total)}</span>
                <div
                  className="w-full rounded-t bg-brand/75 transition group-hover:bg-brand"
                  style={{ height: `${(t.total / max) * 100}%`, minHeight: 2 }}
                  title={`${monthLabel(t.month)}: ${rs(t.total)}`}
                />
              </div>
              <span className={`truncate text-[10px] text-muted ${idx % 2 ? "invisible sm:visible" : ""}`}>{monthLabel(t.month)}</span>
            </div>
          ))}
        </div>
      </Card>

      {counts.suspended > 0 && (
        <p className="mt-4 flex items-center gap-1.5 text-xs text-muted">
          <AlertTriangle size={12} /> {counts.suspended} suspended and {counts.applied} applications in scrutiny are excluded from good standing.
        </p>
      )}
    </>
  );
}
