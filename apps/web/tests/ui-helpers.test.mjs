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
