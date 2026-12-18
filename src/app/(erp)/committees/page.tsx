"use client";

import { useState } from "react";
import { AlertTriangle, Crown } from "lucide-react";
import { Avatar, Badge, Card, CardHeader, Chip, PageHeader, RecordLink, StatTile } from "@/components/ui";
import { useDb } from "@/lib/store";
import { memberById, standingIssues } from "@/lib/data/queries";
import type { Committee } from "@/lib/data/types";

export default function CommitteesPage() {
  const db = useDb();
  const [type, setType] = useState<"All" | Committee["type"]>("All");
  const list = db.committees.filter((c) => type === "All" || c.type === type);

  const seats = db.committees.reduce((t, c) => t + c.seats, 0);
  const filled = db.committees.reduce((t, c) => t + c.memberIds.length, 0);
  const flagged = new Set(db.committees.flatMap((c) => c.memberIds).filter((id) => standingIssues(db, memberById(db, id)!).length));
  const women = db.committees.find((c) => c.name.includes("Women"));

  return (
    <>
      <PageHeader title="Committees" sub="Standing committees of members and departmental committees of the Executive Committee, term 2026–27." />

      <div className="grid grid-cols-2 gap-3 *:min-w-0 lg:grid-cols-4">
        <StatTile label="Committees" value={db.committees.length} hint={`${db.committees.filter((c) => c.type === "Standing").length} standing · ${db.committees.filter((c) => c.type === "Departmental").length} departmental`} />
        <StatTile label="Seats filled" value={`${filled} / ${seats}`} hint={`${seats - filled} open for applications`} />
        <StatTile label="Members needing attention" value={flagged.size} hint="not in good standing" tone={flagged.size ? "warn" : "ok"} />
        <StatTile label="Women Entrepreneurs" value={women?.memberIds.length ?? 0} hint="members on the committee" />
      </div>

      <div className="mt-6 flex gap-2">
        {(["All", "Standing", "Departmental"] as const).map((t) => (
          <Chip key={t} active={type === t} onClick={() => setType(t)}>
            {t}
          </Chip>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 *:min-w-0 md:grid-cols-2 xl:grid-cols-3">
        {list.map((c) => {
          const issues = c.memberIds.map((id) => ({ m: memberById(db, id)!, why: standingIssues(db, memberById(db, id)!) })).filter((x) => x.why.length);
          return (
            <Card key={c.id} className="flex flex-col">
              <CardHeader title={c.name} sub={`${c.memberIds.length} of ${c.seats} seats filled`} action={<Badge tone={c.type === "Standing" ? "brand" : "info"}>{c.type}</Badge>} />
              <div className="px-5 pt-3">
                <div className="h-1.5 rounded-full bg-canvas">
                  <div className="h-1.5 rounded-full bg-brand" style={{ width: `${(c.memberIds.length / c.seats) * 100}%` }} />
                </div>
              </div>
              <ul className="flex-1 space-y-1.5 p-5 pt-3 text-sm">
                {c.memberIds.map((id) => {
                  const m = memberById(db, id)!;
                  const why = standingIssues(db, m);
                  return (
                    <li key={id} className="flex items-center gap-2">
                      <Avatar name={m.rep.name} hue={m.photoHue} size={24} />
                      <span className="min-w-0 flex-1 truncate">
                        <RecordLink href={`/members/${m.id}`}>{m.rep.name}</RecordLink> <span className="text-xs text-muted">· {m.firmName}</span>
                      </span>
                      {id === c.chairId && (
                        <Badge tone="warn">
                          <Crown size={10} /> {c.type === "Standing" ? "Convener" : "Chair"}
                        </Badge>
                      )}
                      {why.length > 0 && <Badge tone="bad">{why.join(", ")}</Badge>}
                    </li>
                  );
                })}
              </ul>
              {issues.length > 0 && (
                <p className="flex items-start gap-2 border-t border-line bg-warn-soft/50 px-5 py-2.5 text-xs text-warn">
                  <AlertTriangle size={13} className="mt-0.5 shrink-0" />
                  {issues.length === 1 ? "1 member is" : `${issues.length} members are`} not in good standing. The rules block their committee applications until it is fixed.
                </p>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}
