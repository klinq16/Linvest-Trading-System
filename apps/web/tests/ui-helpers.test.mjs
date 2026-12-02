import test from "node:test";
import assert from "node:assert/strict";
import { rulerScale } from "../src/lib/ruler.ts";
import { ratingCounts, ratingTone } from "../src/lib/rating.ts";

test("price ruler keeps price, base and the bear–bull band on one axis", () => {
  const r = rulerScale(24000, 30000, 37900, 44000);
  assert.ok(r);
  for (const v of [r.price, r.base, r.bandStart, r.bandEnd]) assert.ok(v >= 0 && v <= 1);
  assert.ok(r.price < r.bandStart, "price below the bear case sits left of the band");
  assert.ok(r.bandStart <= r.base && r.base <= r.bandEnd);
  assert.equal(rulerScale(null, 1, 2, 3), null);
  assert.equal(rulerScale(100, null, 0, null), null);
});

test("summary chips count labels in display order and map tones", () => {
  const counts = ratingCounts(["BÁN", "MUA", "MUA", null, "THEO DÕI", "NẮM GIỮ"]);
  assert.deepEqual(counts, [
    { code: "MUA", count: 2 },
    { code: "NẮM GIỮ", count: 1 },
    { code: "BÁN", count: 1 },
    { code: "THEO DÕI", count: 2 },
  ]);
  assert.equal(ratingTone("MUA"), "deep");
  assert.equal(ratingTone("BÁN"), "high");
  assert.equal(ratingTone(undefined), "none");
});

test("scenario labels are spread so they never overlap", async () => {
  const { spreadLabels } = await import("../src/lib/ruler.ts");
  const out = spreadLabels([300, 310, 320]);
  assert.ok(out[1] - out[0] >= 96 && out[2] - out[1] >= 96);
  assert.ok(out[0] >= 40 && out[2] <= 600);
  assert.deepEqual(spreadLabels([100, 300, 500]), [100, 300, 500]);
});

test("glossary search ignores accents and filters by group", async () => {
  const { filterGlossary } = await import("../src/lib/glossary.ts");
  const keys = (q, c) => filterGlossary(q, c).map(([k]) => k);
  assert.ok(keys("sut giam").includes("drawdown"), "no-accent query finds Sụt giảm");
  assert.deepEqual(keys("", "thi-truong"), ["breadth"]);
  assert.ok(keys("return on", "co-ban").includes("roe"), "English name is searchable");
  assert.equal(keys("khong-co-thuat-ngu-nay").length, 0);
});

test("market breadth and movers use only stocks traded in the latest session", async () => {
  const { breadth, movers, windowBars } = await import("../src/lib/market.ts");
  const s = (ticker, r, cap = 2e12, extra = {}) => ({
    ticker, name: ticker, sector: "X", exchange: "HOSE", market_cap: cap,
    returns: { "1d": r }, ...extra,
  });
  const stocks = [
    s("AAA", 2.5), s("BBB", -1.2), s("CCC", 0.02), s("DDD", 6.9, 5e10),
    s("EEE", -3, 2e12, { stale_price: true }), s("FFF", 1.1, 3e12, { exchange: "HNX", value_20d: 9e11 }),
    s("GGG", 0.4, 3e12, { value_20d: 2e12 }),
    s("HHH", 38.2, 4e12, { value_20d: 2e8 }),
  ];
  assert.deepEqual(breadth(stocks), { up: 5, flat: 1, down: 1, total: 7 });
  assert.deepEqual(breadth(stocks, "HNX"), { up: 1, flat: 0, down: 0, total: 1 });
  const m = movers(stocks);
  assert.deepEqual(m.gainers.map((x) => x.ticker), ["AAA", "FFF", "GGG"], "micro cap DDD and thin HHH excluded");
  assert.deepEqual(m.losers.map((x) => x.ticker), ["BBB"], "stale EEE excluded");
  assert.deepEqual(m.liquid.map((x) => x.ticker), ["GGG", "FFF", "HHH"]);
  const bars = ["2026-01-02", "2026-06-01", "2026-11-25", "2026-12-02"].map((time) => ({ time, close: 1 }));
  assert.equal(windowBars(bars, "1w").length, 2);
  assert.equal(windowBars(bars, "ytd").length, 4);
});

test("VN30 buckets, filters and sorting", async () => {
  const { bucketOf, filterRows, sortRows } = await import("../src/lib/vn30.ts");
  const r = (ticker, rating, conf, upside, extra = {}) => ({
    ticker, name: ticker, sector: "Ngân hàng", status: "ready", rating, confidence: conf,
    upside, total_score: 60, price: 1, liquidity: 1, volatility: 0.3, ...extra,
  });
  const rows = [
    r("AAA", "MUA", "CAO", 0.3), r("BBB", "NẮM GIỮ", "CAO", 0.02),
    r("CCC", "BÁN", "TRUNG BÌNH", -0.2, { sector: "Bán lẻ" }), r("DDD", "MUA", "THẤP", 0.9),
    r("EEE", null, null, null, { status: "pending" }),
  ];
  assert.deepEqual(rows.map(bucketOf), ["low", "fair", "high", "none", "none"]);
  const f = { q: "", sector: "", bucket: "", confidence: "" };
  assert.deepEqual(filterRows(rows, { ...f, bucket: "none" }).map((x) => x.ticker), ["DDD", "EEE"]);
  assert.deepEqual(filterRows(rows, { ...f, sector: "Bán lẻ" }).map((x) => x.ticker), ["CCC"]);
  assert.deepEqual(filterRows(rows, { ...f, q: "aaa" }).map((x) => x.ticker), ["AAA"]);
  assert.deepEqual(sortRows(rows, "gap").map((x) => x.ticker), ["AAA", "BBB", "CCC", "DDD", "EEE"],
    "low-confidence and missing gaps sink");
});
