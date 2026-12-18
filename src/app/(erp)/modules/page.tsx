"use client";

import Link from "next/link";
import { ArrowUpRight, Check, CircleDashed, Clock } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, StatTile, TableWrap } from "@/components/ui";
import { useDb } from "@/lib/store";
import { ALL_MODULES, MODULE_GROUPS, TECH_REQUIREMENTS, type Coverage } from "@/lib/data/modules";
import { cn } from "@/lib/format";

const LABEL: Record<Coverage, string> = { demo: "In this demo", partly: "Partly shown", roadmap: "Roadmap" };
const TONE: Record<Coverage, "ok" | "info" | "neutral"> = { demo: "ok", partly: "info", roadmap: "neutral" };
const ICON: Record<Coverage, React.ReactNode> = {
  demo: <Check size={13} className="text-ok" />,
  partly: <CircleDashed size={13} className="text-info" />,
  roadmap: <Clock size={13} className="text-muted" />,
};

export default function ModulesPage() {
  const db = useDb();
  const count = (c: Coverage) => ALL_MODULES.filter((m) => m.coverage === c).length;

  return (
    <>
      <PageHeader title="All 35 modules" sub="The full ERP scope and what this demo shows today. Every module runs on the same records, approvals and audit trail." />

      <div className="grid grid-cols-2 gap-3 *:min-w-0 lg:grid-cols-4">
        <StatTile label="Modules in scope" value={ALL_MODULES.length} hint="7 groups, A to G" />
        <StatTile label="Working in this demo" value={count("demo")} tone="ok" />
        <StatTile label="Partly shown" value={count("partly")} />
        <StatTile label="On the roadmap" value={count("roadmap")} hint="phases 1–4 after the demo" />
      </div>

      <div className="mt-6 grid grid-cols-1 gap-4 *:min-w-0 lg:grid-cols-2">
        {MODULE_GROUPS.map((g) => (
          <Card key={g.code}>
            <CardHeader title={`${g.code}. ${g.title}`} sub={`${g.modules.filter((m) => m.coverage !== "roadmap").length} of ${g.modules.length} shown`} />
            <ul className="divide-y divide-line">
              {g.modules.map((m) => {
                const body = (
                  <div className={cn("flex items-start gap-3 px-5 py-3", m.href && "hover:bg-canvas/70")}>
                    <span className="mt-0.5 w-6 shrink-0 text-right text-xs font-semibold text-muted">{m.no}</span>
                    <div className="min-w-0 flex-1">
                      <p className={cn("text-sm font-medium", m.coverage === "roadmap" ? "text-muted" : "text-ink")}>{m.name}</p>
                      <p className="text-xs text-muted">{m.note}</p>
                    </div>
                    <Badge tone={TONE[m.coverage]}>
                      {ICON[m.coverage]} {m.coverage === "roadmap" ? `Phase ${m.phase}` : LABEL[m.coverage]}
                    </Badge>
                    {m.href && <ArrowUpRight size={14} className="mt-0.5 shrink-0 text-muted" />}
                  </div>
                );
                return (
                  <li key={m.no}>
                    {m.href === "munshi" ? (
                      <button className="block w-full text-left" onClick={() => window.dispatchEvent(new CustomEvent("munshi:ask", { detail: "What needs my attention today?" }))}>
                        {body}
                      </button>
                    ) : m.href ? (
                      <Link href={m.href}>{body}</Link>
                    ) : (
                      body
                    )}
                  </li>
                );
              })}
            </ul>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <CardHeader title="H. Mandatory technical requirements" sub="Apply across all 35 modules" />
        <ul className="grid grid-cols-1 divide-y divide-line md:grid-cols-2 md:divide-y-0">
          {TECH_REQUIREMENTS.map((r, i) => (
            <li key={r.name} className="flex items-start gap-3 border-line px-5 py-3 md:border-b md:odd:border-r">
              <span className="mt-0.5 w-6 shrink-0 text-right text-xs font-semibold text-muted">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink">{r.name}</p>
                <p className="text-xs text-muted">{r.note}</p>
              </div>
              <Badge tone={TONE[r.coverage]}>
                {ICON[r.coverage]} {LABEL[r.coverage]}
              </Badge>
            </li>
          ))}
        </ul>
      </Card>

      <Card className="mt-6" >
        <div id="audit" className="scroll-mt-20" />
        <CardHeader title="Audit trail" sub={`Every action in the system, newest first · ${db.audit.length} entries · entries cannot be edited or removed`} />
        <TableWrap>
          <thead>
            <tr>
              <th>When</th>
              <th>User</th>
              <th>Action</th>
              <th>Record</th>
              <th>Detail</th>
            </tr>
          </thead>
          <tbody>
            {db.audit.slice(0, 25).map((a) => (
              <tr key={a.id}>
                <td className="whitespace-nowrap text-muted">{a.at.slice(0, 16).replace("T", " ")}</td>
                <td className="whitespace-nowrap">{a.user}</td>
                <td>{a.action}</td>
                <td className="whitespace-nowrap font-medium">{a.record}</td>
                <td className="max-w-[320px] truncate text-muted">{a.detail ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Card>
    </>
  );
}
