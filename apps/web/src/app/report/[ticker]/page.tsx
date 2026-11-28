import { Suspense } from "react";
import ReportPage from "@/features/reports/report-page";
export default async function Page({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = await params;
  return (
    <Suspense fallback={<p>Đang mở báo cáo…</p>}>
      <ReportPage ticker={ticker.toUpperCase()} />
    </Suspense>
  );
}
