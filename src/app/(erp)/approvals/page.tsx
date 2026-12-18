"use client";

import Link from "next/link";
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Badge, Button, Card, CardHeader, Empty, Notice, PageHeader, RecordLink } from "@/components/ui";
import { useStore } from "@/lib/store";
import { memberById, pendingApprovals } from "@/lib/data/queries";
import { decideApproval, presidentName } from "@/lib/data/actions";
import { CURRENT_USER } from "@/lib/data/config";
import type { Approval } from "@/lib/data/types";
import { date, rs } from "@/lib/format";

export default function ApprovalsPage() {
  const { db, update } = useStore();
  const [msg, setMsg] = useState<{ tone: "ok" | "warn"; text: string } | null>(null);
  const pending = pendingApprovals(db);
  const decided = db.approvals.filter((a) => a.status !== "Pending" && a.decidedAt).sort((a, b) => (a.decidedAt! < b.decidedAt! ? 1 : -1));
  const president = presidentName(db);

  function decide(a: Approval, decision: "Approved" | "Rejected", signer = CURRENT_USER.name) {
    let res: ReturnType<typeof decideApproval> = { done: false, reason: "" };
    update((d) => {
      res = decideApproval(d, a.id, decision, signer);
    });
    if (res.done) setMsg({ tone: "ok", text: `${decision}: ${a.title}. History and audit log updated.` });
    else if (res.reason === "Waiting for second officer") setMsg({ tone: "ok", text: `Signed 1 of 2: ${a.title}. A second officer must sign before it takes effect.` });
    else setMsg({ tone: "warn", text: res.reason });
  }

  return (
    <>
      <PageHeader title="Approvals" sub={`${pending.length} waiting · signed in as ${CURRENT_USER.name}, ${CURRENT_USER.role}`} />

      {msg && (
        <Notice tone={msg.tone} onClose={() => setMsg(null)}>
          {msg.text}
        </Notice>
      )}

      <Card>
        <CardHeader title="Waiting" sub="Newest first" />
        {pending.length === 0 ? (
          <Empty>Nothing is waiting for approval.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {pending.map((a) => {
              const m = a.memberId ? memberById(db, a.memberId) : undefined;
              const signed = a.signedBy ?? [];
              const needsPresident = a.level === "President" || (a.level === "Two-officer" && signed.includes(CURRENT_USER.name));
              return (
                <li key={a.id} className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-medium text-ink">{a.title}</p>
                      {a.level === "Two-officer" && <Badge tone="warn">Two officers · {signed.length} of 2 signed</Badge>}
                      {a.level === "President" && <Badge tone="info">President decides</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {a.kind} · from {a.submittedBy} · {date(a.submittedAt)}
                      {a.amount ? ` · ${rs(a.amount)}` : ""}
                      {m && (
                        <>
                          {" · "}
                          <RecordLink href={`/members/${m.id}`}>{m.memberNo.startsWith("CH/") ? m.memberNo : m.firmName}</RecordLink>
                        </>
                      )}
                    </p>
                    {a.note && <p className="mt-1 text-xs text-ink">Reason: {a.note}</p>}
                    {signed.length > 0 && <p className="mt-1 text-xs text-muted">Signed by {signed.join(", ")}</p>}
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    {a.kind === "Service request" && a.refId ? (
                      <Link href={`/services/${a.refId}`} className="inline-flex h-8 items-center rounded-lg bg-brand px-3 text-xs font-medium text-white hover:bg-brand-strong">
                        Review document →
                      </Link>
                    ) : needsPresident ? (
                      <Button size="sm" variant="secondary" onClick={() => decide(a, "Approved", president)} title="Demo: act as the President to show the second signature">
                        <ShieldCheck size={14} /> Sign as President ({president.split(" ").slice(0, 2).join(" ")}) · demo
                      </Button>
                    ) : (
                      <>
                        <Button size="sm" variant="secondary" onClick={() => decide(a, "Rejected")}>
                          Reject
                        </Button>
                        <Button size="sm" onClick={() => decide(a, "Approved")}>
                          {a.level === "Two-officer" ? "Sign (1 of 2)" : "Approve"}
                        </Button>
                      </>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      {decided.length > 0 && (
        <Card className="mt-6">
          <CardHeader title="Decided today" />
          <ul className="divide-y divide-line">
            {decided.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                <span className="min-w-0 truncate">{a.title}</span>
                <span className="flex shrink-0 items-center gap-2 text-xs text-muted">
                  {(a.signedBy ?? []).join(" + ")}
                  <Badge tone={a.status === "Approved" ? "ok" : "bad"}>{a.status}</Badge>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
