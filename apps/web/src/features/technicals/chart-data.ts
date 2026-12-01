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

export type Point = { time: string; value: number };

// RSI with Wilder smoothing, seeded by the average of the first `period`
// moves (same as backend modules/technicals/indicators.py `rsi`).
export function rsi(bars: DailyBar[], period = 14): Point[] {
  const points: Point[] = [];
  if (bars.length <= period) return points;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const move = bars[i].close - bars[i - 1].close;
    gain += Math.max(move, 0);
    loss += Math.max(-move, 0);
  }
  gain /= period;
  loss /= period;
  const value = () =>
    gain === 0 && loss === 0 ? 50 : loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  points.push({ time: bars[period].time, value: value() });
  for (let i = period + 1; i < bars.length; i++) {
    const move = bars[i].close - bars[i - 1].close;
    gain = (gain * (period - 1) + Math.max(move, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-move, 0)) / period;
    points.push({ time: bars[i].time, value: value() });
  }
  return points;
}

// EMA over arbitrary points, seeded by the first complete SMA.
function emaPoints(points: Point[], period: number): Point[] {
  const out: Point[] = [];
  let sum = 0;
  let previous = 0;
  points.forEach((p, i) => {
    if (i < period) {
      sum += p.value;
      if (i === period - 1) {
        previous = sum / period;
        out.push({ time: p.time, value: previous });
      }
      return;
    }
    previous = p.value * (2 / (period + 1)) + previous * (1 - 2 / (period + 1));
    out.push({ time: p.time, value: previous });
  });
  return out;
}

export type Macd = { macd: Point[]; signal: Point[]; histogram: Point[] };

// MACD = EMA(fast) − EMA(slow); signal = EMA(signal) of MACD.
export function macd(bars: DailyBar[], fast = 12, slow = 26, signal = 9): Macd {
  const closes = bars.map((b) => ({ time: b.time, value: b.close }));
  const slowLine = new Map(emaPoints(closes, slow).map((p) => [p.time, p.value]));
  const line = emaPoints(closes, fast)
    .filter((p) => slowLine.has(p.time))
    .map((p) => ({ time: p.time, value: p.value - slowLine.get(p.time)! }));
  const signalLine = emaPoints(line, signal);
  const byTime = new Map(line.map((p) => [p.time, p.value]));
  return {
    macd: line,
    signal: signalLine,
    histogram: signalLine.map((p) => ({
      time: p.time,
      value: byTime.get(p.time)! - p.value,
    })),
  };
}

export type Bands = { upper: Point[]; middle: Point[]; lower: Point[] };

// Bollinger: SMA(period) ± width × population standard deviation.
export function bollinger(bars: DailyBar[], period = 20, width = 2): Bands {
  const bands: Bands = { upper: [], middle: [], lower: [] };
  for (let i = period - 1; i < bars.length; i++) {
    const window = bars.slice(i - period + 1, i + 1).map((b) => b.close);
    const mean = window.reduce((a, b) => a + b, 0) / period;
    const sd = Math.sqrt(window.reduce((a, b) => a + (b - mean) ** 2, 0) / period);
    const time = bars[i].time;
    bands.middle.push({ time, value: mean });
    bands.upper.push({ time, value: mean + width * sd });
    bands.lower.push({ time, value: mean - width * sd });
  }
  return bands;
}

// One plain-language sentence per indicator for beginners; never a trade call.
export function readIndicators(r: Point[], m: Macd): string[] {
  const out: string[] = [];
  const lastRsi = r.at(-1)?.value;
  if (lastRsi != null) {
    const v = lastRsi.toFixed(0);
    out.push(
      lastRsi > 70
        ? `RSI ${v}: trên 70 — vùng "quá mua" theo quy ước; giá đã tăng nhanh, không phải tín hiệu bán chắc chắn.`
        : lastRsi < 30
          ? `RSI ${v}: dưới 30 — vùng "quá bán" theo quy ước; giá đã giảm nhanh, không phải tín hiệu mua chắc chắn.`
          : `RSI ${v}: trong vùng 30–70, đà giá chưa ở mức cực đoan.`,
    );
  }
  const line = m.macd.at(-1)?.value;
  const sig = m.signal.at(-1)?.value;
  const prevHist = m.histogram.at(-2)?.value;
  const hist = m.histogram.at(-1)?.value;
  if (line != null && sig != null && hist != null) {
    const crossed =
      prevHist != null && Math.sign(prevHist) !== Math.sign(hist) && hist !== 0;
    out.push(
      (line > sig
        ? "MACD đang trên đường tín hiệu: đà tăng đang mạnh hơn"
        : "MACD đang dưới đường tín hiệu: đà giảm đang mạnh hơn") +
        (crossed ? " (vừa cắt qua ở phiên gần nhất)." : "."),
    );
  }
  return out;
}
