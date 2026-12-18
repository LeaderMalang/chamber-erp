"use client";

import { useState } from "react";
import { Button, Modal, inputCls } from "./ui";
import { useStore } from "@/lib/store";
import { recordPayment, type PayMode } from "@/lib/data/actions";
import { accountName, memberById } from "@/lib/data/queries";
import { incomeAccountFor } from "@/lib/data/seed";
import type { Invoice, Voucher } from "@/lib/data/types";
import { rs } from "@/lib/format";

const MODES: PayMode[] = ["1Link", "Online (card)", "JazzCash", "Easypaisa", "Bank deposit", "Cheque", "Cash"];

const bankFor = (mode: PayMode) => (mode === "Cash" ? "1-01-001" : mode === "Bank deposit" || mode === "Cheque" ? "1-02-001" : "1-02-002");

/** Records a payment and shows, before confirming, exactly which voucher will be posted. */
export function RecordPaymentModal({ invoice, onClose, onDone }: { invoice: Invoice | null; onClose: () => void; onDone: (v: Voucher) => void }) {
  const { db, update } = useStore();
  const [mode, setMode] = useState<PayMode>("1Link");
  if (!invoice) return null;
  const m = memberById(db, invoice.memberId)!;
  const amount = invoice.amount - invoice.paid;
  const income = incomeAccountFor(invoice.head, m.memberClass);

  return (
    <Modal open onClose={onClose} title={`Record payment — ${invoice.invoiceNo}`}>
      <p className="text-sm text-muted">
        {invoice.head}
        {invoice.ref ? ` (${invoice.ref})` : ""} · {m.firmName}
      </p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{rs(amount)}</p>

      <label className="mt-4 block text-xs font-medium text-muted">
        Received by
        <select value={mode} onChange={(e) => setMode(e.target.value as PayMode)} className={inputCls + " mt-1"}>
          {MODES.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </label>

      <div className="mt-4 rounded-lg bg-canvas p-3 text-xs">
        <p className="mb-2 font-medium text-ink">
          This voucher will post automatically ({mode === "Cash" ? "CRV" : "BRV"}):
        </p>
        <table className="w-full">
          <tbody className="[&_td]:py-1">
            <tr>
              <td className="text-ink">Dr {accountName(db, bankFor(mode))}</td>
              <td className="text-right tabular-nums">{rs(amount)}</td>
            </tr>
            <tr>
              <td className="pl-4 text-ink">Cr {accountName(db, income)}</td>
              <td className="text-right tabular-nums">{rs(amount)}</td>
            </tr>
          </tbody>
        </table>
        <p className="mt-2 text-muted">Invoice will be marked paid and the member&apos;s history updated.</p>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button
          onClick={() => {
            let v: Voucher | undefined;
            update((d) => {
              v = recordPayment(d, invoice.id, mode);
            });
            if (v) onDone(v);
          }}
        >
          Confirm and post
        </Button>
      </div>
    </Modal>
  );
}
