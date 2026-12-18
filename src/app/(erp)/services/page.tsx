import { Suspense } from "react";
import { ServicesView } from "./services-view";

export default function Page() {
  return (
    <Suspense>
      <ServicesView />
    </Suspense>
  );
}
