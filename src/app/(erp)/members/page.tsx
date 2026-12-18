import { Suspense } from "react";
import { MembersView } from "./members-view";

export default function Page() {
  return (
    <Suspense>
      <MembersView />
    </Suspense>
  );
}
