import { Suspense } from "react";
import BacktestStock from "@/features/backtests/stock-detail";

export default async function Page({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = await params;
  const t = ticker.toUpperCase();
  return (
    <Suspense fallback={<p>Đang mở backtest {t}…</p>}>
      <BacktestStock key={t} ticker={t} />
    </Suspense>
  );
}
