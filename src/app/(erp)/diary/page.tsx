"use client";

import { useState } from "react";
import { ArrowDownLeft, ArrowUpRight, Lock, Plus, Search } from "lucide-react";
import { Badge, Button, Card, Chip, Modal, Notice, PageHeader, RecordLink, StatTile, TableWrap, inputCls } from "@/components/ui";
import { useStore } from "@/lib/store";
import { memberById, searchMembers } from "@/lib/data/queries";
import { addDiaryEntry, advanceDiary, nextDiaryStatus } from "@/lib/data/actions";
import type { DiaryEntry } from "@/lib/data/types";
import { date } from "@/lib/format";

const tone = (s: DiaryEntry["status"]) => (s === "Filed" ? "neutral" : s === "Dispatched" || s === "Replied" ? "ok" : s === "Received" ? "warn" : "info");
const OFFICERS = ["Secretary General", "Accounts Officer", "Services Officer", "Membership Officer"];

export default function DiaryPage() {
  const { db, update } = useStore();
  const [dir, setDir] = useState<"All" | DiaryEntry["direction"]>("All");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState<DiaryEntry | null>(null);

  const s = q.trim().toLowerCase();
  const rows = db.diary.filter((d) => (dir === "All" || d.direction === dir) && (!s || [d.diaryNo, d.party, d.subject, d.markedTo].some((x) => x.toLowerCase().includes(s))));
  const monthFrom = db.today.slice(0, 8) + "01";
  const thisMonth = db.diary.filter((d) => d.date >= monthFrom);
  const pending = db.diary.filter((d) => d.direction === "Inward" && (d.status === "Received" || d.status === "Marked" || d.status === "Under process"));

  return (
    <>
      <PageHeader
        title="Diary & Letters"
        sub="Every letter received or sent gets an automatic diary number. Entries move forward through their lifecycle; none can be deleted."
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus size={15} /> New diary entry
          </Button>
        }
      />

      {done && (
        <Notice onClose={() => setDone(null)}>
          Recorded as <strong>{done.diaryNo}</strong> · {done.direction} · {done.party} — marked to {done.markedTo}. Logged in the audit trail.
        </Notice>
      )}

      <div className="grid grid-cols-2 gap-3 *:min-w-0 lg:grid-cols-4">
        <StatTile label="Inward this month" value={thisMonth.filter((d) => d.direction === "Inward").length} />
        <StatTile label="Outward this month" value={thisMonth.filter((d) => d.direction === "Outward").length} />
        <StatTile label="Inward letters pending" value={pending.length} hint="received, marked or under process" tone={pending.length ? "warn" : "ok"} />
        <StatTile label="Last numbers" value={<span className="text-base">{lastNo(db.diary, "IN")}</span>} hint={lastNo(db.diary, "OUT")} />
      </div>

      <Card className="mt-6">
        <div className="space-y-3 border-b border-line p-4">
          <label className="relative block">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Diary no., party, subject or officer" className={inputCls + " pl-9"} aria-label="Search diary" />
          </label>
          <div className="flex gap-2">
            {(["All", "Inward", "Outward"] as const).map((d) => (
              <Chip key={d} active={dir === d} onClick={() => setDir(d)}>
                {d} · {d === "All" ? db.diary.length : db.diary.filter((x) => x.direction === d).length}
              </Chip>
            ))}
          </div>
        </div>
        <TableWrap>
          <thead>
            <tr>
              <th>Diary no.</th>
              <th>Date</th>
              <th>{dir === "Outward" ? "To" : dir === "Inward" ? "From" : "From / to"}</th>
              <th>Subject</th>
              <th>Marked to / signed by</th>
              <th>Status</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => {
              const next = nextDiaryStatus(d.status);
              const m = d.memberId ? memberById(db, d.memberId) : undefined;
              return (
                <tr key={d.id}>
                  <td className="whitespace-nowrap font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      {d.direction === "Inward" ? <ArrowDownLeft size={13} className="text-info" /> : <ArrowUpRight size={13} className="text-ok" />}
                      {d.diaryNo}
                    </span>
                  </td>
                  <td className="whitespace-nowrap">{date(d.date)}</td>
                  <td className="max-w-[200px] truncate">{m ? <RecordLink href={`/members/${m.id}`}>{m.firmName}</RecordLink> : d.party}</td>
                  <td className="max-w-[280px] truncate">{d.subject}</td>
                  <td className="whitespace-nowrap">{d.markedTo}</td>
                  <td>
                    <Badge tone={tone(d.status)}>{d.status}</Badge>
                  </td>
                  <td className="whitespace-nowrap text-right">
                    {next ? (
                      <Button size="sm" variant="secondary" onClick={() => update((x) => advanceDiary(x, d.id))}>
                        → {next}
                      </Button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs text-muted">
                        <Lock size={11} /> Closed
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
        <p className="border-t border-line px-5 py-3 text-xs text-muted">
          {rows.length} entries. A wrong entry is corrected with a new entry that refers to it; the original stays on record.
        </p>
      </Card>

      <NewEntry
        open={open}
        onClose={() => setOpen(false)}
        onSave={(p) => {
          let e: DiaryEntry | undefined;
          update((x) => {
            e = addDiaryEntry(x, p);
          });
          setOpen(false);
          if (e) setDone(e);
        }}
      />
    </>
  );
}

function lastNo(diary: DiaryEntry[], kind: "IN" | "OUT") {
  return diary
    .map((d) => d.diaryNo)
    .filter((n) => n.includes(`/${kind}/`))
    .sort()
    .at(-1) ?? "—";
}

function NewEntry({ open, onClose, onSave }: { open: boolean; onClose: () => void; onSave: (p: Parameters<typeof addDiaryEntry>[1]) => void }) {
  const { db } = useStore();
  const [direction, setDirection] = useState<DiaryEntry["direction"]>("Inward");
  const [party, setParty] = useState("");
  const [subject, setSubject] = useState("");
  const [markedTo, setMarkedTo] = useState(OFFICERS[0]);
  const matches = party.trim().length >= 3 ? searchMembers(db, party).slice(0, 3) : [];
  const [memberId, setMemberId] = useState<string | undefined>();
  const member = memberId ? memberById(db, memberId) : undefined;

  return (
    <Modal open={open} onClose={onClose} title="New diary entry">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!party.trim() || !subject.trim()) return;
          onSave({ direction, party: member?.firmName ?? party.trim(), subject: subject.trim(), markedTo, memberId });
          setParty("");
          setSubject("");
          setMemberId(undefined);
        }}
        className="space-y-4 text-sm"
      >
        <div className="flex gap-2">
          {(["Inward", "Outward"] as const).map((d) => (
            <Chip key={d} active={direction === d} onClick={() => setDirection(d)}>
              {d}
            </Chip>
          ))}
        </div>
        <label className="block">
          <span className="text-xs font-medium text-muted">{direction === "Inward" ? "Received from" : "Sent to"}</span>
          <input
            value={member?.firmName ?? party}
            onChange={(e) => {
              setParty(e.target.value);
              setMemberId(undefined);
            }}
            className={inputCls + " mt-1"}
            placeholder="Department, embassy or member firm"
            required
          />
        </label>
        {!member && matches.length > 0 && (
          <div className="-mt-2 flex flex-wrap gap-1.5">
            <span className="text-xs text-muted">Member firm?</span>
            {matches.map((m) => (
              <Chip key={m.id} onClick={() => setMemberId(m.id)}>
                {m.firmName}
              </Chip>
            ))}
          </div>
        )}
        <label className="block">
          <span className="text-xs font-medium text-muted">Subject</span>
          <input value={subject} onChange={(e) => setSubject(e.target.value)} className={inputCls + " mt-1"} required />
        </label>
        <label className="block">
          <span className="text-xs font-medium text-muted">{direction === "Inward" ? "Mark to" : "Signed by"}</span>
          <select value={markedTo} onChange={(e) => setMarkedTo(e.target.value)} className={inputCls + " mt-1"}>
            {OFFICERS.map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
        <p className="text-xs text-muted">The diary number is given automatically when you save. {member ? "It will also appear in the member's lifetime history." : ""}</p>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit">Save entry</Button>
        </div>
      </form>
    </Modal>
  );
}
