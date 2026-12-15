import { Suspense } from "react";
import { BookingDesk } from "@/components/demo/operations/bookings";

export const metadata = { title: "Bookings" };

export default function Page() {
  return <Suspense fallback={<p>Loading…</p>}><BookingDesk /></Suspense>;
}
