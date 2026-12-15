import { Reports } from "@/components/demo/desk/reports";
import { BookingsReportView } from "@/features/reports/components/bookings-report-view";

export const metadata = { title: "Bookings Report" };

export default function BookingsReportPage() {
  if (process.env.NEXT_PUBLIC_APP_MODE === "demo") return <Reports initial="bookings" />;
  return <BookingsReportView />;
}
