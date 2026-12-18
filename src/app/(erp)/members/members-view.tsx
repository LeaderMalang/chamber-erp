"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Search } from "lucide-react";
import { Avatar, Card, Chip, Empty, PageHeader, StatusBadge, TableWrap, inputCls } from "@/components/ui";
import { useDb } from "@/lib/store";
import { outstandingFor, searchMembers } from "@/lib/data/queries";
import type { MemberStatus } from "@/lib/data/types";
import { rs } from "@/lib/format";

const STATUSES: MemberStatus[] = ["Active", "Due for renewal", "Defaulter", "Suspended", "Applied", "Cancelled"];

export function MembersView() {
  const db = useDb();
  const router = useRouter();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [status, setStatus] = useState<MemberStatus | "All">((params.get("status") as MemberStatus) ?? "All");
  const [cls, setCls] = useState("All");
  const [sector, setSector] = useState("All");

  const sectors = useMemo(() => [...new Set(db.members.map((m) => m.sector))].sort(), [db.members]);
  const base = searchMembers(db, q).filter((m) => (cls === "All" || m.memberClass === cls) && (sector === "All" || m.sector === sector));
  const rows = base.filter((m) => status === "All" || m.status === status).sort((a, b) => a.firmName.localeCompare(b.firmName));

  return (
    <>
      <PageHeader title="Members" sub={`${db.members.length} firms on the register · records are never deleted`} />

      <Card className="mb-4 space-y-3 p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <label className="relative flex-1">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Firm, membership no., CNIC, NTN, representative, sector, city"
              className={inputCls + " pl-9"}
              aria-label="Search members"
            />
          </label>
          <select value={cls} onChange={(e) => setCls(e.target.value)} className={inputCls + " sm:w-40"} aria-label="Class">
            <option value="All">All classes</option>
            <option>Corporate</option>
            <option>Associate</option>
          </select>
          <select value={sector} onChange={(e) => setSector(e.target.value)} className={inputCls + " sm:w-48"} aria-label="Sector">
            <option value="All">All sectors</option>
            {sectors.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          <Chip active={status === "All"} onClick={() => setStatus("All")}>
            All · {base.length}
          </Chip>
          {STATUSES.map((s) => (
            <Chip key={s} active={status === s} onClick={() => setStatus(s)}>
              {s} · {base.filter((m) => m.status === s).length}
            </Chip>
          ))}
        </div>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <Empty>No member matches “{q}”. Try a CNIC, NTN or membership number.</Empty>
        ) : (
          <TableWrap>
            <thead>
              <tr>
                <th>Firm</th>
                <th>Class</th>
                <th>Sector · City</th>
                <th>Authorized representative</th>
                <th>Status</th>
                <th className="text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => {
                const due = outstandingFor(db, m.id);
                return (
                  <tr key={m.id} onClick={() => router.push(`/members/${m.id}`)} className="cursor-pointer hover:bg-canvas/70">
                    <td>
                      <div className="flex items-center gap-3">
                        <Avatar name={m.firmName} hue={m.photoHue} size={32} />
                        <div className="min-w-0">
                          <Link href={`/members/${m.id}`} onClick={(e) => e.stopPropagation()} className="block truncate font-medium text-ink">
                            {m.firmName}
                          </Link>
                          <p className="text-xs text-muted">{m.memberNo}</p>
                        </div>
                      </div>
                    </td>
                    <td>{m.memberClass}</td>
                    <td>
                      {m.sector}
                      <span className="block text-xs text-muted">{m.city}</span>
                    </td>
                    <td>
                      {m.rep.name}
                      <span className="block text-xs text-muted">{m.rep.designation}</span>
                    </td>
                    <td>
                      <StatusBadge status={m.status} />
                    </td>
                    <td className={"text-right tabular-nums " + (due > 0 ? "font-medium text-bad" : "text-muted")}>{due > 0 ? rs(due) : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </TableWrap>
        )}
      </Card>
    </>
  );
}
