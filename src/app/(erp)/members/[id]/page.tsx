import { Suspense } from "react";
import { Member360 } from "./member-360";

export default function Page() {
  return (
    <Suspense>
      <Member360 />
    </Suspense>
  );
}
