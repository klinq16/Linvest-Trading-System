import test from "node:test";
import assert from "node:assert/strict";
import {
  visibleBars,
  paddedDomain,
} from "../src/features/reports/chart-data.ts";
import {
  movingAverage,
  validCandle,
} from "../src/features/technicals/chart-data.ts";
import { normalizeIndices } from "../src/features/market/comparison-data.ts";

const bars = Array.from({ length: 100 }, (_, i) => ({
  time: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
  open: 100 + i,
  high: 102 + i,
  low: 99 + i,
  close: 101 + i,
  volume: i,
}));

test("PDF range selects calendar days and EMA retains full-history warmup", () => {
  const shown = visibleBars(bars, 30);
  assert.equal(shown.length, 31);
  const ema = movingAverage(bars, { kind: "EMA", period: 50 }).filter(
    (p) => p.time >= shown[0].time,
  );
  assert.equal(ema.length, shown.length);
  assert.equal(movingAverage(shown, { kind: "EMA", period: 50 }).length, 0);
  assert.equal(visibleBars(bars, 0).length, 100);
  assert.deepEqual(visibleBars([], 90), []);
});

test("PDF never invents missing OHLC or conceals negative financial values", () => {
  assert.equal(validCandle({ ...bars[0], open: null }), false);
  assert.equal(validCandle({ ...bars[0], high: 1 }), false);
  const [low, high] = paddedDomain([-100, 300], true);
  assert.ok(low < -100 && high > 300);
  assert.equal(paddedDomain([100, 300], true)[0], 0);
  assert.equal(paddedDomain([-100, -300], true)[1], 0);
  const [flatLow, flatHigh] = paddedDomain([0, 0], true);
  assert.ok(flatLow < 0 && flatHigh > 0);
});

test("comparison rebases both series to one common visible session", () => {
  const result = normalizeIndices(
    {
      stock: bars,
      benchmark: bars
        .slice(3)
        .map((b) => ({ time: b.time, close: b.close * 2 })),
    },
    30,
  );
  assert.equal(result.length, 31);
  assert.equal(result[0].stock, 100);
  assert.equal(result[0].benchmark, 100);
  assert.equal(result.at(-1).stock, result.at(-1).benchmark);
});
