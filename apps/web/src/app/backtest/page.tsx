import { Suspense } from "react";
import MarketBacktest from "@/features/backtests/market";

export default function Page() {
  return (
    <Suspense fallback={<p>Đang mở backtest…</p>}>
      <MarketBacktest />
    </Suspense>
  );
}
