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
const { movingAverage, validCandle } = moduleExports;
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
