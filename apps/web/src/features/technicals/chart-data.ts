export type DailyBar = {
  time: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  volume: number | null;
};
export type Average = { kind: "EMA" | "SMA"; period: number };
export const averageId = (line: Average) => `${line.kind}${line.period}`;
export function validCandle(bar: DailyBar) {
  const { open, high, low, close } = bar;
  return (
    [open, high, low, close].every(
      (v) => typeof v === "number" && Number.isFinite(v) && v > 0,
    ) &&
    high! >= Math.max(open!, close, low!) &&
    low! <= Math.min(open!, close, high!)
  );
}
// EMA is seeded with the first complete SMA, matching the backend methodology.
// Always calculate on the full history, independently of the visible range.
export function movingAverage(bars: DailyBar[], { kind, period }: Average) {
  if (!Number.isInteger(period) || period < 2 || period > 250) return [];
  let sum = 0;
  let previous = 0;
  const points: { time: string; value: number }[] = [];
  bars.forEach((bar, i) => {
    sum += bar.close;
    if (i >= period) sum -= bars[i - period].close;
    if (i < period - 1) return;
    previous =
      kind === "SMA" || i === period - 1
        ? sum / period
        : bar.close * (2 / (period + 1)) + previous * (1 - 2 / (period + 1));
    points.push({ time: bar.time, value: previous });
  });
  return points;
}
