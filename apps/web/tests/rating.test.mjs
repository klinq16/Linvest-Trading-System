import test from "node:test";
import assert from "node:assert/strict";
import { ratingLabel, relabelText } from "../src/lib/rating.ts";

test("stored rating codes map to valuation-position labels", () => {
  assert.equal(ratingLabel("MUA"), "Định giá thấp rõ rệt");
  assert.equal(ratingLabel("THEO DÕI"), "Chưa đủ cơ sở kết luận");
  assert.equal(ratingLabel(null), "Chưa đủ cơ sở kết luận");
  assert.equal(ratingLabel("XYZ"), "XYZ");
});

test("narrative text is relabelled without partial matches", () => {
  assert.equal(
    relabelText("Xếp hạng KÉM KHẢ QUAN, trước đó KHẢ QUAN."),
    "Xếp hạng Cao hơn ước tính, trước đó Thấp hơn ước tính.",
  );
  // Lower-case Vietnamese verbs are not rating codes.
  assert.equal(relabelText("nhà đầu tư mua và bán"), "nhà đầu tư mua và bán");
  assert.equal(relabelText("MUA."), "Định giá thấp rõ rệt.");
});
