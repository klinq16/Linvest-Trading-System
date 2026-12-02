// Pure helpers for the market overview: breadth, movers and index statistics.
// Everything is derived from data the API already serves (heatmap snapshot,
// index history), so the overview never shows invented numbers.

export type HeatStock = {
  ticker: string;
  name: string;
  sector: string;
  exchange: string;
  price?: number | null;
  market_cap?: number | null;
  value_20d?: number | null;
  stale_price?: boolean;
  returns?: { "1d"?: number | null; "1m"?: number | null; "3m"?: number | null };
};

export type Exchange = "HOSE" | "HNX" | "UPCOM";
export const EXCHANGES: { id: Exchange; label: string }[] = [
  { id: "HOSE", label: "HOSE" },
  { id: "HNX", label: "HNX" },
  { id: "UPCOM", label: "UPCoM" },
];

// Stocks that traded in the latest common session, with a 1-day return.
export function sessionStocks(stocks: HeatStock[], exchange?: Exchange) {
  return stocks.filter(
    (s) =>
      !s.stale_price &&
      s.returns?.["1d"] != null &&
      Number.isFinite(s.returns["1d"]) &&
      (!exchange || s.exchange?.toUpperCase() === exchange),
  );
}

// 1-day moves within ±0.05% count as unchanged (reference-price rounding).
export function direction(r: number): "up" | "flat" | "down" {
  return r > 0.05 ? "up" : r < -0.05 ? "down" : "flat";
}

export function breadth(stocks: HeatStock[], exchange?: Exchange) {
  const out = { up: 0, flat: 0, down: 0, total: 0 };
  for (const s of sessionStocks(stocks, exchange)) {
    out[direction(s.returns!["1d"]!)] += 1;
    out.total += 1;
  }
  return out;
}

// Top movers among companies worth at least `minCap` (1.000 tỷ đồng) that
// trade at least `minValue` (1 tỷ đồng) a session on average: in thin stocks
// the "1-day" move can span several days without trades and exceed any limit.
export function movers(stocks: HeatStock[], n = 5, minCap = 1e12, minValue = 1e9) {
  const eligible = sessionStocks(stocks).filter(
    (s) => (s.market_cap ?? 0) >= minCap && (s.value_20d == null || s.value_20d >= minValue),
  );
  const by = (sign: 1 | -1) =>
    [...eligible]
      .filter((s) => sign * s.returns!["1d"]! > 0.05)
      .sort((a, b) => sign * (b.returns!["1d"]! - a.returns!["1d"]!))
      .slice(0, n);
  const liquid = stocks
    .filter((s) => !s.stale_price && (s.value_20d ?? 0) > 0)
    .sort((a, b) => b.value_20d! - a.value_20d!)
    .slice(0, n);
  return { gainers: by(1), losers: by(-1), liquid };
}

export type IndexBar = { time: string; close: number; volume?: number | null };

// Change over a calendar window ending at the last bar; YTD from 1 January.
export function windowBars(bars: IndexBar[], range: "1w" | "1m" | "3m" | "6m" | "1y" | "ytd") {
  const last = bars.at(-1)?.time;
  if (!last) return [];
  const end = new Date(`${last}T00:00:00Z`);
  const start = new Date(end);
  if (range === "ytd") start.setUTCMonth(0, 1);
  else start.setUTCDate(start.getUTCDate() - { "1w": 7, "1m": 30, "3m": 91, "6m": 182, "1y": 365 }[range]);
  const from = start.toISOString().slice(0, 10);
  return bars.filter((b) => b.time >= from);
}
