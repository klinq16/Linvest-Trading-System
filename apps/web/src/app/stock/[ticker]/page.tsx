import { Suspense } from "react";
import StockDetail from "@/features/stocks/detail";
export default async function Page({
  params,
}: {
  params: Promise<{ ticker: string }>;
}) {
  const { ticker } = await params;
  return (
    <Suspense fallback={<p>Đang mở hồ sơ…</p>}>
      <StockDetail key={ticker} ticker={ticker.toUpperCase()} />
    </Suspense>
  );
}
