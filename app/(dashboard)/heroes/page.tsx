import { Suspense } from "react";
import { Directory } from "@/components/demo/operations/people";

export const metadata = { title: "Heroes" };

export default function Page() {
  return <Suspense fallback={<p>Loading…</p>}><Directory hero /></Suspense>;
}
