import { Suspense } from "react";
import { ServiceDetail } from "./service-detail";

export default function Page() {
  return (
    <Suspense>
      <ServiceDetail />
    </Suspense>
  );
}
