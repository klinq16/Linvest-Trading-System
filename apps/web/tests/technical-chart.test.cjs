const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const source = fs.readFileSync(
  path.join(__dirname, "../src/features/technicals/chart-data.ts"),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
const moduleExports = {};
new Function("exports", compiled)(moduleExports);
const { movingAverage, validCandle, rsi, macd, bollinger, readIndicators } = moduleExports;
const bars = [10, 20, 30, 60, 10].map((close, i) => ({
  time: `2026-11-0${i + 1}`,
  close,
}));

test("EMA waits for a complete SMA seed and then weights new prices", () => {
  assert.deepEqual(movingAverage(bars, { kind: "EMA", period: 3 }), [
    { time: "2026-11-03", value: 20 },
    { time: "2026-11-04", value: 40 },
    { time: "2026-11-05", value: 25 },
  ]);
});
test("SMA rolls the window instead of using EMA weighting", () => {
  assert.deepEqual(
    movingAverage(bars, { kind: "SMA", period: 3 }).map((p) => p.value),
    [20, 110 / 3, 100 / 3],
  );
});
test("insufficient history and invalid periods never produce points", () => {
  for (const period of [0, 1, 2.5, 251, 200])
    assert.deepEqual(movingAverage(bars, { kind: "EMA", period }), []);
});
test("EMA29 and EMA50 start only at their actual warm-up session", () => {
  const history = Array.from({ length: 60 }, (_, i) => ({
    time: String(i),
    close: 100,
  }));
  for (const period of [29, 50]) {
    const points = movingAverage(history, { kind: "EMA", period });
    assert.equal(points[0].time, String(period - 1));
    assert.equal(points.length, 61 - period);
    assert.ok(points.every((p) => p.value === 100));
  }
});
test("missing or inconsistent OHLC never becomes a synthetic candle", () => {
  const candle = { open: 100, high: 110, low: 90, close: 105 };
  assert.equal(validCandle(candle), true);
  for (const patch of [
    { open: null },
    { high: 99 },
    { low: 106 },
    { close: NaN },
    { open: 0 },
  ])
    assert.equal(validCandle({ ...candle, ...patch }), false);
});

const series = (closes) =>
  closes.map((close, i) => ({
    time: `2026-${String(1 + Math.floor(i / 28)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")}`,
    close,
  }));
// Same closes as checked against the backend (modules/technicals/indicators.py).
const shared = series([100,102,101,105,107,106,108,110,109,111,115,114,113,117,118,116,120,119,121,125,124,126,123,127,129,128,130,131,129,133,135,134,136,138,137,140,139,141,143,142]);

test("RSI uses Wilder smoothing and matches the backend", () => {
  assert.equal(rsi(series(Array.from({ length: 20 }, (_, i) => 10 + i))).at(-1).value, 100);
  assert.equal(rsi(series(Array.from({ length: 20 }, (_, i) => 50 - i))).at(-1).value, 0);
  assert.equal(rsi(series(Array(20).fill(10))).at(-1).value, 50);
  assert.equal(rsi(series([1, 2, 3])).length, 0);
  assert.ok(Math.abs(rsi(shared).at(-1).value - 75.3438062974084) < 1e-9);
});

test("MACD histogram is MACD minus signal and matches the backend", () => {
  const m = macd(shared);
  assert.ok(Math.abs(m.macd.at(-1).value - 7.385428572111977) < 1e-9);
  assert.ok(Math.abs(m.signal.at(-1).value - 7.493633817372768) < 1e-9);
  const last = m.histogram.at(-1);
  assert.ok(Math.abs(last.value - (m.macd.at(-1).value - m.signal.at(-1).value)) < 1e-12);
  assert.equal(m.signal.length, m.histogram.length);
});

test("Bollinger bands collapse on flat prices and match the backend", () => {
  const flat = bollinger(series(Array(25).fill(10)));
  assert.deepEqual(
    [flat.upper.at(-1).value, flat.middle.at(-1).value, flat.lower.at(-1).value],
    [10, 10, 10],
  );
  assert.ok(Math.abs(bollinger(shared).upper.at(-1).value - 145.24791648579037) < 1e-9);
});

test("Plain-language reading never gives a trade instruction", () => {
  const text = readIndicators(rsi(shared), macd(shared)).join(" ");
  assert.match(text, /RSI 75: trên 70/);
  assert.match(text, /không phải tín hiệu bán chắc chắn/);
  assert.match(text, /MACD đang dưới đường tín hiệu/);
});
