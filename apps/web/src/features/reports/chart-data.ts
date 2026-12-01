import type { DailyBar } from "../technicals/chart-data";

export function visibleBars(bars: DailyBar[], days: number) {
  if (!bars.length || days === 0) return bars;
  const last = new Date(`${bars.at(-1)!.time}T00:00:00Z`);
  last.setUTCDate(last.getUTCDate() - days);
  const cutoff = last.toISOString().slice(0, 10);
  return bars.filter((b) => b.time >= cutoff);
}

export function paddedDomain(values: number[], includeZero = false) {
  const finite = values.filter(Number.isFinite);
  const low = Math.min(...finite, ...(includeZero ? [0] : []));
  const high = Math.max(...finite, ...(includeZero ? [0] : []));
  if (!finite.length) return [0, 1];
  const gap = high - low || Math.abs(high) * 0.05 || 1;
  return [
    includeZero && low === 0 && high > 0 ? 0 : low - gap * 0.08,
    includeZero && high === 0 && low < 0 ? 0 : high + gap * 0.08,
  ];
}
