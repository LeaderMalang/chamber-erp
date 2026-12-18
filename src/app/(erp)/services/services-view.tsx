"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { MessageCircle, Search } from "lucide-react";
import { Badge, Card, CardHeader, Chip, Empty, PageHeader, StatTile, TableWrap, inputCls } from "@/components/ui";
import { useDb } from "@/lib/store";
import { memberById, servicesInRange } from "@/lib/data/queries";
import type { ServiceStatus, ServiceType } from "@/lib/data/types";
import { date, rs } from "@/lib/format";

const TYPES: ServiceType[] = ["Visa recommendation letter", "Certificate of Origin", "Document attestation", "Membership verification letter"];
export const statusTone = (s: ServiceStatus) => (s === "Issued" ? "ok" : s === "Rejected" ? "bad" : s === "Under review" ? "ai" : "warn");

export function ServicesView() {
  const db = useDb();
  const router = useRouter();
  const [type, setType] = useState<ServiceType | "All">("All");
  const [q, setQ] = useState("");

  const pending = db.services.filter((s) => s.status === "Under review").sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  const monthFrom = db.today.slice(0, 8) + "01";
  const thisMonth = servicesInRange(db, monthFrom, db.today).filter((s) => s.status === "Issued");
  const s = q.trim().toLowerCase();
  const rows = db.services
    .filter((r) => type === "All" || r.type === type)
    .filter((r) => {
      if (!s) return true;
      const m = memberById(db, r.memberId);
      return r.requestNo.toLowerCase().includes(s) || (r.country ?? "").toLowerCase().includes(s) || (m?.firmName.toLowerCase().includes(s) ?? false);
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));

  return (
    <>
      <PageHeader title="Services & Certificates" sub="Visa letters, Certificates of Origin, attestation. Every issued document carries a QR code anyone can verify." />

      <div className="grid grid-cols-2 gap-3 *:min-w-0 lg:grid-cols-4">
        <StatTile label="Waiting for your review" value={pending.length} tone={pending.length ? "warn" : "ok"} />
        <StatTile label="Issued this month" value={thisMonth.length} hint={rs(thisMonth.reduce((t, r) => t + r.fee, 0)) + " in fees"} tone="ok" />
        <StatTile label="Visa letters this month" value={thisMonth.filter((r) => r.type === "Visa recommendation letter").length} />
        <StatTile label="Requests via WhatsApp" value={db.services.filter((r) => r.channel === "WhatsApp").length} hint="all time" />
      </div>

      <Card className="mt-6">
        <CardHeader title="Waiting for your review" sub="Fee already paid · newest first" />
        {pending.length === 0 ? (
          <Empty>Nothing waiting. All requests are processed.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {pending.map((r) => {
              const m = memberById(db, r.memberId)!;
              return (
                <li key={r.id}>
                  <Link href={`/services/${r.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3 hover:bg-canvas/70">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink">
                        {r.type}
                        {r.country ? ` — ${r.country}` : ""}
                      </p>
                      <p className="truncate text-xs text-muted">
                        {r.requestNo} · {m.firmName} · {date(r.createdAt)}
                      </p>
                    </div>
                    {r.channel === "WhatsApp" && (
                      <Badge tone="ok">
                        <MessageCircle size={11} /> WhatsApp
                      </Badge>
                    )}
                    <span className="text-xs font-medium text-brand">Review →</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card className="mt-6">
        <div className="space-y-3 border-b border-line p-4">
          <label className="relative block">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Request no., firm or country" className={inputCls + " pl-9"} aria-label="Search requests" />
          </label>
          <div className="flex gap-2 overflow-x-auto pb-1">
            <Chip active={type === "All"} onClick={() => setType("All")}>
              All · {db.services.length}
            </Chip>
            {TYPES.map((t) => (
              <Chip key={t} active={type === t} onClick={() => setType(t)}>
                {t} · {db.services.filter((r) => r.type === t).length}
              </Chip>
            ))}
          </div>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <th>Request</th>
              <th>Member</th>
              <th>Type</th>
              <th>For</th>
              <th>Channel</th>
              <th>Date</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 100).map((r) => (
              <tr key={r.id} onClick={() => router.push(`/services/${r.id}`)} className="cursor-pointer hover:bg-canvas/70">
                <td className="whitespace-nowrap font-medium text-brand">{r.requestNo}</td>
                <td className="max-w-[220px] truncate">{memberById(db, r.memberId)?.firmName}</td>
                <td>{r.type}</td>
                <td>{r.country ?? "—"}</td>
                <td>{r.channel}</td>
                <td className="whitespace-nowrap">{date(r.createdAt)}</td>
                <td>
                  <Badge tone={statusTone(r.status)}>{r.status}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        {rows.length > 100 && <p className="border-t border-line px-5 py-3 text-xs text-muted">Showing the latest 100 of {rows.length}. Search to narrow down.</p>}
      </Card>
    </>
  );
}
