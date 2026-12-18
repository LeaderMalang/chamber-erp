import { Suspense } from "react";
import { VoucherDetail } from "./voucher-detail";

export default function Page() {
  return (
    <Suspense>
      <VoucherDetail />
    </Suspense>
  );
}
