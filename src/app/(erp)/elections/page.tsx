"use client";

import { useState } from "react";
import { Search, ShieldCheck, Sparkles } from "lucide-react";
import { Avatar, Badge, Button, Card, CardHeader, Chip, PageHeader, RecordLink, StatTile, TableWrap, Tabs, inputCls } from "@/components/ui";
import { useDb } from "@/lib/store";
import { memberById, voterList, type VoterExclusion } from "@/lib/data/queries";
import { NEXT_ELECTION } from "@/lib/data/config";
import type { Election, Member } from "@/lib/data/types";
import { date } from "@/lib/format";

type Tab = "voters" | "results" | "schedule";

export default function ElectionsPage() {
  const db = useDb();
  const [tab, setTab] = useState<Tab>("voters");
  const v = voterList(db, NEXT_ELECTION.minMembershipYears);
  const last = db.elections[db.elections.length - 1];

  return (
    <>
      <PageHeader
        title="Elections & Voter List"
        sub={`Term ${NEXT_ELECTION.term}. The voter list is built from the rules, not by hand, and every exclusion has a reason.`}
        actions={
          <Button variant="ai" onClick={() => window.dispatchEvent(new CustomEvent("munshi:ask", { detail: "Who is excluded from the voter list and why?" }))}>
            <Sparkles size={15} /> Ask AI Munshi
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 *:min-w-0 lg:grid-cols-4">
        <StatTile label="Eligible voters (preview)" value={v.eligible.length} hint={`${v.byClass.Corporate} Corporate · ${v.byClass.Associate} Associate`} tone="ok" />
        <StatTile label="Excluded by the rules" value={v.excluded.length} hint="each with its reason" tone="warn" />
        <StatTile label={`Turnout, ${last.term}`} value={`${last.turnoutPct}%`} hint={`of ${last.voters} voters`} />
        <StatTile label="Polling day" value={date(NEXT_ELECTION.schedule.find(([k]) => k === "Polling")![1])} hint={`term ${NEXT_ELECTION.term}`} />
      </div>

      <div className="mt-6">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { id: "voters", label: "Voter list" },
            { id: "results", label: "Results archive" },
            { id: "schedule", label: `Schedule ${NEXT_ELECTION.term}` },
          ]}
        />
      </div>

      <div className="mt-4">
        {tab === "voters" && <VoterTab v={v} />}
        {tab === "results" && (
          <div className="space-y-6">
            {[...db.elections].reverse().map((e) => (
              <ResultCard key={e.id} e={e} />
            ))}
          </div>
        )}
        {tab === "schedule" && (
          <Card>
            <CardHeader title={`Election schedule ${NEXT_ELECTION.term}`} sub="Dates as set by the Election Commission (draft). Each step opens and closes in the system on its date." />
            <ol className="divide-y divide-line">
              {NEXT_ELECTION.schedule.map(([step, when], i) => (
                <li key={step} className="flex items-center gap-4 px-5 py-3 text-sm">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-canvas text-xs font-semibold text-muted">{i + 1}</span>
                  <span className="flex-1 text-ink">{step}</span>
                  <span className="whitespace-nowrap text-muted">{when.split(" → ").map(date).join(" → ")}</span>
                </li>
              ))}
            </ol>
            <p className="border-t border-line px-5 py-3 text-xs text-muted">
              Rules come from the Trade Organizations Act 2013, the Trade Organizations Rules and the Chamber&apos;s articles. Biometric verification on polling day is on the roadmap, subject to DGTO approval.
            </p>
          </Card>
        )}
      </div>
    </>
  );
}

const RULES: [string, string][] = [
  ["Membership valid", "fees paid, not a defaulter"],
  ["Not suspended or cancelled", ""],
  [`Member for at least ${NEXT_ELECTION.minMembershipYears} years`, "as per the Chamber's rules"],
  ["Representative's CNIC valid", "on the cutoff date"],
];

function VoterTab({ v }: { v: ReturnType<typeof voterList> }) {
  const db = useDb();
  const [view, setView] = useState<"eligible" | "excluded">("eligible");
  const [cls, setCls] = useState<"All" | Member["memberClass"]>("All");
  const [reason, setReason] = useState<VoterExclusion | "All">("All");
  const [q, setQ] = useState("");
  const s = q.trim().toLowerCase();
  const match = (m: Member) => (cls === "All" || m.memberClass === cls) && (!s || m.firmName.toLowerCase().includes(s) || m.memberNo.toLowerCase().includes(s) || m.rep.name.toLowerCase().includes(s));

  const eligible = v.eligible.filter(match);
  const excluded = v.excluded.filter((e) => match(e.member) && (reason === "All" || e.reasons.includes(reason)));

  return (
    <div className="grid grid-cols-1 gap-6 *:min-w-0 xl:grid-cols-[300px_1fr]">
      <Card className="h-fit">
        <CardHeader title="Rules applied" sub={`Preview on today's records (${date(v.cutoff)}). The final list uses the cutoff date.`} action={<ShieldCheck size={16} className="text-ok" />} />
        <ul className="space-y-2.5 p-5 text-sm">
          {RULES.map(([r, n]) => (
            <li key={r} className="flex gap-2">
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-ok" />
              <span>
                <span className="text-ink">{r}</span>
                {n && <span className="text-muted"> — {n}</span>}
              </span>
            </li>
          ))}
        </ul>
        <div className="border-t border-line p-5">
          <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted">Why firms are excluded</p>
          <ul className="space-y-1.5 text-sm">
            {(Object.entries(v.reasonCounts) as [VoterExclusion, number][])
              .sort((a, b) => b[1] - a[1])
              .map(([r, n]) => (
                <li key={r}>
                  <button
                    onClick={() => {
                      setView("excluded");
                      setReason(r);
                    }}
                    className="flex w-full justify-between rounded px-1 py-0.5 text-left hover:bg-canvas"
                  >
                    <span className="text-ink">{r}</span>
                    <span className="font-medium text-muted">{n}</span>
                  </button>
                </li>
              ))}
          </ul>
          <p className="mt-3 text-[11px] text-muted">A firm can have more than one reason. Removed voters stay on record, marked with the reason.</p>
        </div>
      </Card>

      <Card>
        <div className="space-y-3 border-b border-line p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Chip active={view === "eligible"} onClick={() => setView("eligible")}>
              Eligible · {v.eligible.length}
            </Chip>
            <Chip active={view === "excluded"} onClick={() => setView("excluded")}>
              Excluded · {v.excluded.length}
            </Chip>
            <span className="mx-1 h-4 w-px bg-line" />
            {(["All", "Corporate", "Associate"] as const).map((c) => (
              <Chip key={c} active={cls === c} onClick={() => setCls(c)}>
                {c}
              </Chip>
            ))}
            {view === "excluded" && reason !== "All" && (
              <Chip active onClick={() => setReason("All")}>
                {reason} ✕
              </Chip>
            )}
          </div>
          <label className="relative block">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Firm, membership no. or representative" className={inputCls + " pl-9"} aria-label="Search voter list" />
          </label>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <th>#</th>
              <th>Firm</th>
              <th>Membership no.</th>
              <th>Class</th>
              <th>Voter (representative)</th>
              <th>{view === "eligible" ? "Member since" : "Reason"}</th>
            </tr>
          </thead>
          <tbody>
            {(view === "eligible" ? eligible.map((m) => ({ member: m, reasons: [] as VoterExclusion[] })) : excluded).slice(0, 150).map(({ member: m, reasons }, i) => (
              <tr key={m.id}>
                <td className="text-muted">{i + 1}</td>
                <td className="max-w-[240px]">
                  <div className="flex items-center gap-2">
                    <Avatar name={m.firmName} hue={m.photoHue} size={26} />
                    <span className="truncate">
                      <RecordLink href={`/members/${m.id}`}>{m.firmName}</RecordLink>
                    </span>
                  </div>
                </td>
                <td className="whitespace-nowrap">{m.memberNo}</td>
                <td>{m.memberClass}</td>
                <td className="whitespace-nowrap">{m.rep.name}</td>
                <td>
                  {view === "eligible" ? (
                    <span className="whitespace-nowrap">{date(m.joinDate)}</span>
                  ) : (
                    <div className="flex flex-wrap gap-1">
                      {reasons.map((r) => (
                        <Badge key={r} tone={r === "Dues not paid" || r === "Suspended" ? "bad" : "warn"}>
                          {r === "Membership under minimum period" ? `Joined ${date(m.joinDate)}` : r === "Representative CNIC expired" ? `CNIC expired ${date(m.rep.cnicExpiry)}` : r}
                        </Badge>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
        <p className="border-t border-line px-5 py-3 text-xs text-muted">
          {view === "eligible" ? `${eligible.length} voters` : `${excluded.length} firms`} shown · {db.members.length} member records checked. The provisional list goes to the portal for objections (max 5 voters per objection).
        </p>
      </Card>
    </div>
  );
}

function ResultCard({ e }: { e: Election }) {
  const db = useDb();
  const officers = e.results.filter((r) => !r.post.startsWith("Executive"));
  const ec = e.results.filter((r) => r.post.startsWith("Executive"));
  const posts = [...new Set(officers.map((r) => r.post))];
  return (
    <Card>
      <CardHeader title={`Election ${e.term}`} sub={`Polling ${date(e.pollingDate)} · turnout ${e.turnoutPct}% of ${e.voters} voters · results are permanent and cannot be edited`} />
      <div className="grid grid-cols-1 gap-0 *:min-w-0 lg:grid-cols-2">
        <div className="border-b border-line lg:border-b-0 lg:border-r">
          <p className="px-5 pt-4 text-xs font-medium uppercase tracking-wide text-muted">Office bearers</p>
          <ul className="divide-y divide-line">
            {posts.map((post) => {
              const rs = officers.filter((r) => r.post === post).sort((a, b) => a.rank - b.rank);
              const total = rs.reduce((t, r) => t + r.votes, 0);
              return (
                <li key={post} className="px-5 py-3">
                  <p className="mb-2 text-sm font-medium text-ink">{post}</p>
                  {rs.map((r) => {
                    const m = memberById(db, r.memberId)!;
                    return (
                      <div key={r.memberId} className="mb-1.5 flex items-center gap-2 text-sm">
                        <Avatar name={m.rep.name} hue={m.photoHue} size={24} />
                        <span className="min-w-0 flex-1 truncate">
                          <RecordLink href={`/members/${m.id}`}>{m.rep.name}</RecordLink> <span className="text-xs text-muted">· {m.firmName}</span>
                        </span>
                        <span className="w-24 shrink-0">
                          <span className="block h-1.5 rounded-full bg-canvas">
                            <span className={`block h-1.5 rounded-full ${r.outcome === "Won" ? "bg-ok" : "bg-line"}`} style={{ width: `${(r.votes / total) * 100}%` }} />
                          </span>
                        </span>
                        <span className="w-12 shrink-0 text-right tabular-nums text-muted">{r.votes}</span>
                        {r.outcome === "Won" ? <Badge tone="ok">Elected</Badge> : <span className="w-[52px]" />}
                      </div>
                    );
                  })}
                </li>
              );
            })}
          </ul>
        </div>
        <div>
          <p className="px-5 pt-4 text-xs font-medium uppercase tracking-wide text-muted">Executive Committee · top 12 elected</p>
          <ol className="grid grid-cols-1 gap-x-4 px-5 py-3 sm:grid-cols-2">
            {ec
              .sort((a, b) => a.rank - b.rank)
              .map((r) => {
                const m = memberById(db, r.memberId)!;
                return (
                  <li key={r.memberId} className="flex items-center gap-2 py-1 text-sm">
                    <span className="w-5 text-right text-xs text-muted">{r.rank}</span>
                    <span className="min-w-0 flex-1 truncate">
                      <RecordLink href={`/members/${m.id}`}>{m.rep.name}</RecordLink>
                    </span>
                    <span className="tabular-nums text-xs text-muted">{r.votes}</span>
                    <span className={`h-2 w-2 rounded-full ${r.outcome === "Won" ? "bg-ok" : "bg-line"}`} title={r.outcome} />
                  </li>
                );
              })}
          </ol>
        </div>
      </div>
    </Card>
  );
}
