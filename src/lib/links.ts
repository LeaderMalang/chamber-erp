import type { Db } from "./data/types";

/** Where a record reference (voucher no., request no., …) lives in the app, if it has a page. */
export function refHref(db: Db, ref?: string): string | undefined {
  if (!ref) return undefined;
  const v = db.vouchers.find((x) => x.voucherNo === ref);
  if (v) return `/accounts/vouchers/${v.id}`;
  const s = db.services.find((x) => x.requestNo === ref);
  if (s) return `/services/${s.id}`;
  return undefined;
}
