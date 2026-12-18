"use client";

import { Qr, useOrigin } from "./qr";
import { CHAMBER } from "@/lib/data/config";
import { verifyCode } from "@/lib/data/queries";
import type { Member, ServiceRequest } from "@/lib/data/types";
import { date } from "@/lib/format";

const COUNTRY_NAME: Record<string, string> = {
  UAE: "the United Arab Emirates",
  UK: "the United Kingdom",
  USA: "the United States of America",
  Netherlands: "the Netherlands",
};
const countryName = (c?: string) => (c ? (COUNTRY_NAME[c] ?? c) : "");
const mission = (c?: string) => (c === "UAE" || c === "Saudi Arabia" ? `Consulate General of ${countryName(c)}` : `Embassy of ${countryName(c)}`);

/** The issued document as the member receives it: letterhead, body, signature, QR. */
export function ServiceDocument({ req, member }: { req: ServiceRequest; member: Member }) {
  const origin = useOrigin();
  const issued = req.status === "Issued";
  const code = verifyCode(req);
  const url = `${origin}/verify?c=${code}`;
  const when = req.issuedAt ?? req.createdAt;
  const [from, to] = (req.travelDates ?? "").split(" to ");

  return (
    <article className="relative mx-auto w-full max-w-[680px] overflow-hidden bg-white p-8 text-[13px] leading-relaxed text-[#1b2430] shadow-sm ring-1 ring-line sm:p-10 print:max-w-none print:shadow-none print:ring-0">
      {!issued && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="-rotate-[24deg] select-none text-6xl font-bold tracking-widest text-bad/12 sm:text-7xl">DRAFT</span>
        </div>
      )}

      <header className="flex items-start gap-4 border-b-2 border-brand pb-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-brand text-base font-bold text-white">AM</span>
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-brand-strong">{CHAMBER.name}</p>
          <p className="urdu text-sm text-muted" lang="ur">
            {CHAMBER.urdu}
          </p>
          <p className="text-[11px] text-muted">Chamber House, Civic Centre · Licensed under the Trade Organizations Act, 2013</p>
        </div>
      </header>

      <div className="mt-4 flex justify-between text-[12px]">
        <span>
          Ref: <b>{req.requestNo}</b>
        </span>
        <span>Date: {date(when)}</span>
      </div>

      {req.type === "Visa recommendation letter" && (
        <>
          <p className="mt-5">
            The Visa Officer
            <br />
            {mission(req.country)}
            <br />
            Islamabad
          </p>
          <p className="mt-4 font-semibold underline underline-offset-2">Subject: Recommendation for business visa — M/s {member.firmName}</p>
          <p className="mt-3">Dear Sir / Madam,</p>
          <p className="mt-2">
            This is to certify that M/s <b>{member.firmName}</b>, {member.city}, is a registered <b>{member.memberClass}</b> member of this
            Chamber vide membership no. <b>{member.memberNo}</b>, valid until {date(member.expiryDate)}. The firm is {/^[aeiou]/i.test(member.nature) ? "an" : "a"}{" "}
            {member.nature.toLowerCase()} in the {member.sector.toLowerCase()} sector.
          </p>
          <p className="mt-2">
            The following representative{(req.travellers?.length ?? 0) > 1 ? "s" : ""} of the firm intend
            {(req.travellers?.length ?? 0) > 1 ? "" : "s"} to visit {countryName(req.country)} for {req.purpose?.toLowerCase() ?? "business"}
            {from ? ` from ${date(from)} to ${date(to)}` : ""}:
          </p>
          <table className="mt-3 w-full border-collapse text-[12px] [&_td]:border [&_td]:border-line [&_td]:px-2 [&_td]:py-1.5 [&_th]:border [&_th]:border-line [&_th]:bg-canvas [&_th]:px-2 [&_th]:py-1.5 [&_th]:text-left">
            <thead>
              <tr>
                <th>Name</th>
                <th>Designation</th>
                <th>Passport no.</th>
              </tr>
            </thead>
            <tbody>
              {req.travellers?.map((t) => (
                <tr key={t.passportNo}>
                  <td>{t.name}</td>
                  <td>{t.designation}</td>
                  <td>{t.passportNo}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3">
            The Chamber recommends that a business visa may kindly be granted. This letter does not create any financial liability for the Chamber.
          </p>
        </>
      )}

      {req.type === "Certificate of Origin" && (
        <>
          <p className="mt-5 text-center text-base font-semibold tracking-wide">CERTIFICATE OF ORIGIN</p>
          <p className="mt-4">
            This is to certify that the goods exported by M/s <b>{member.firmName}</b>, {member.city} (membership no. <b>{member.memberNo}</b>, NTN{" "}
            {member.ntn}) for shipment to <b>{countryName(req.country)}</b> are of <b>Pakistani origin</b>, on the basis of the exporter&apos;s declaration and
            supporting documents examined by the Chamber.
          </p>
        </>
      )}

      {req.type !== "Visa recommendation letter" && req.type !== "Certificate of Origin" && (
        <>
          <p className="mt-5 text-center text-base font-semibold tracking-wide">{req.type.toUpperCase()}</p>
          <p className="mt-4">
            This is to certify that M/s <b>{member.firmName}</b> is a registered {member.memberClass} member of this Chamber, membership no.{" "}
            <b>{member.memberNo}</b>, valid until {date(member.expiryDate)}.
          </p>
        </>
      )}

      <footer className="mt-8 flex items-end justify-between gap-6">
        <div>
          {issued ? (
            <>
              <p className="font-[cursive] text-lg text-brand-strong">{req.approvedBy}</p>
              <p className="border-t border-line pt-1 font-semibold">{req.approvedBy}</p>
              <p className="text-[12px] text-muted">Secretary General</p>
            </>
          ) : (
            <p className="text-[12px] text-bad">Not valid until approved by the Secretary General.</p>
          )}
        </div>
        {issued && (
          <div className="flex items-end gap-3 text-right">
            <div className="text-[10px] leading-snug text-muted">
              Scan to verify
              <br />
              or enter code at
              <br />
              <span className="text-ink">{origin.replace(/^https?:\/\//, "") || "this site"}/verify</span>
              <br />
              <b className="text-[12px] tracking-wider text-ink">{code}</b>
            </div>
            <Qr value={url} size={96} />
          </div>
        )}
      </footer>
    </article>
  );
}
