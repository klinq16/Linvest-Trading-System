import { macd, movingAverage, rsi, type DailyBar } from "@/features/technicals/chart-data";
import type { IndexBar } from "./market";

// Statistics and plain-language technical read for one index history.
export function indexStats(bars: IndexBar[]) {
  if (bars.length < 2) return null;
  const closes = bars.map((b) => b.close);
  const last = bars.at(-1)!;
  const year = bars.slice(-250);
  const returns = closes.slice(1).map((c, i) => Math.log(c / closes[i]));
  const recent = returns.slice(-250);
  const mean = recent.reduce((a, b) => a + b, 0) / recent.length;
  const variance = recent.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, recent.length - 1);
  const daily: DailyBar[] = bars.map((b) => ({
    time: b.time,
    open: b.close,
    high: b.close,
    low: b.close,
    close: b.close,
    volume: b.volume ?? null,
  }));
  const ema20 = movingAverage(daily, { kind: "EMA", period: 20 }).at(-1)?.value;
  const ema50 = movingAverage(daily, { kind: "EMA", period: 50 }).at(-1)?.value;
  const r = rsi(daily, 14).at(-1)?.value;
  const m = macd(daily);
  const hist = m.histogram.at(-1)?.value;
  return {
    last: last.close,
    high52: Math.max(...year.map((b) => b.close)),
    low52: Math.min(...year.map((b) => b.close)),
    volatility: Math.sqrt(variance) * Math.sqrt(250),
    trend: ema20 == null || ema50 == null ? null : ema20 > ema50 ? "up" : "down",
    rsi: r ?? null,
    macd: hist == null ? null : hist >= 0 ? "positive" : "negative",
  };
}

