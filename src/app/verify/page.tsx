import { Suspense } from "react";
import { VerifyView } from "./verify-view";

export const metadata = { title: "Verify a document" };

export default function Page() {
  return (
    <Suspense>
      <VerifyView />
    </Suspense>
  );
}
