"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { BadgeCheck, ShieldAlert, ShieldX } from "lucide-react";
import { Button, inputCls } from "@/components/ui";
import { useDb } from "@/lib/store";
import { findByVerifyCode, memberById, verifyCode } from "@/lib/data/queries";
import { CHAMBER, PRODUCT, VENDOR } from "@/lib/data/config";
import { date } from "@/lib/format";

/** Public page: an embassy or customs officer scans the QR and sees whether the document is genuine. */
export function VerifyView() {
  const db = useDb();
  const params = useSearchParams();
  const initial = params.get("c") ?? "";
  const [input, setInput] = useState(initial);
  const [query, setQuery] = useState(initial);

  const q = query.trim();
  const doc = q ? (findByVerifyCode(db, q) ?? db.services.find((s) => s.requestNo.toUpperCase() === q.toUpperCase() && s.status === "Issued")) : undefined;
  const m = doc ? memberById(db, doc.memberId) : undefined;
  const mask = (p: string) => p.slice(0, 2) + "•••" + p.slice(-3);

  return (
    <div className="min-h-screen bg-canvas">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-5 py-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-brand text-sm font-bold text-white">AM</span>
          <div className="leading-tight">
            <p className="text-sm font-semibold text-ink">{CHAMBER.name}</p>
            <p className="text-xs text-muted">Document verification</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-5 py-8">
        <h1 className="text-xl font-semibold tracking-tight text-ink">Is this document genuine?</h1>
        <p className="mt-1 text-sm text-muted">Scan the QR code on the letter or certificate, or type the 8-character code printed under it.</p>

        <form
          className="mt-5 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(input);
          }}
        >
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. 7KQ3-PX9D or VL/2026/0151" className={inputCls + " h-11 font-mono uppercase tracking-wider"} aria-label="Verification code" />
          <Button className="h-11">Verify</Button>
        </form>

        {q && !doc && (
          <div className="mt-6 rounded-xl bg-bad-soft p-5 ring-1 ring-inset ring-bad/25">
            <p className="flex items-center gap-2 font-semibold text-bad">
              <ShieldX size={20} /> No document found
            </p>
            <p className="mt-1 text-sm text-bad/90">
              The Chamber has not issued a document with code “{q}”. Do not accept it. Call the Chamber to report it.
            </p>
          </div>
        )}

        {doc && m && doc.status === "Rejected" && (
          <div className="mt-6 rounded-xl bg-warn-soft p-5 ring-1 ring-inset ring-warn/25">
            <p className="flex items-center gap-2 font-semibold text-warn">
              <ShieldAlert size={20} /> Not valid
            </p>
            <p className="mt-1 text-sm">Request {doc.requestNo} was returned and no document was issued.</p>
          </div>
        )}

        {doc && m && doc.status === "Issued" && (
          <div className="mt-6 overflow-hidden rounded-xl bg-surface ring-1 ring-ok/30">
            <div className="flex items-center gap-3 bg-ok-soft px-5 py-4">
              <BadgeCheck size={28} className="text-ok" />
              <div>
                <p className="font-semibold text-ok">Genuine document</p>
                <p className="text-xs text-ok/80">Issued by {CHAMBER.name}</p>
              </div>
            </div>
            <dl className="grid grid-cols-[minmax(120px,auto)_1fr] gap-x-4 gap-y-2.5 p-5 text-sm">
              <dt className="text-muted">Document</dt>
              <dd className="text-ink">{doc.type}</dd>
              <dt className="text-muted">Number</dt>
              <dd className="font-medium text-ink">{doc.requestNo}</dd>
              <dt className="text-muted">Issued on</dt>
              <dd className="text-ink">{date(doc.issuedAt ?? doc.createdAt)}</dd>
              <dt className="text-muted">Signed by</dt>
              <dd className="text-ink">{doc.approvedBy}, Secretary General</dd>
              <dt className="text-muted">Member firm</dt>
              <dd className="text-ink">
                {m.firmName} <span className="text-muted">({m.memberNo})</span>
              </dd>
              <dt className="text-muted">Membership today</dt>
              <dd className="text-ink">{m.status === "Active" || m.status === "Due for renewal" ? `In good standing, valid until ${date(m.expiryDate)}` : m.status}</dd>
              {doc.country && (
                <>
                  <dt className="text-muted">{doc.type === "Certificate of Origin" ? "Destination" : "Country"}</dt>
                  <dd className="text-ink">{doc.country}</dd>
                </>
              )}
              {doc.travellers && (
                <>
                  <dt className="text-muted">Travellers</dt>
                  <dd className="space-y-0.5 text-ink">
                    {doc.travellers.map((t) => (
                      <p key={t.passportNo}>
                        {t.name} <span className="text-muted">· passport {mask(t.passportNo)}</span>
                      </p>
                    ))}
                  </dd>
                </>
              )}
              <dt className="text-muted">Code</dt>
              <dd className="font-mono text-ink">{verifyCode(doc)}</dd>
            </dl>
            <p className="border-t border-line px-5 py-3 text-xs text-muted">Check that the names and numbers above match the paper you hold.</p>
          </div>
        )}

        <p className="mt-10 text-center text-xs text-muted">
          {PRODUCT} by {VENDOR} · Demo build with fictional data ·{" "}
          <Link href="/" className="underline">
            Staff login
          </Link>
        </p>
      </main>
    </div>
  );
}
