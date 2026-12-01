import test from "node:test";
import assert from "node:assert/strict";
import { authorized, reportURL } from "../src/lib/pdf-policy.ts";

const origin = "https://linvest-demo-web.vercel.app";
const valid = `${origin}/report/VCB?snapshot=${"a".repeat(32)}&render=1`;

test("renderer requires a configured, exact bearer credential", () => {
  assert.equal(authorized(null, ""), false);
  assert.equal(authorized("Bearer secret", ""), false);
  assert.equal(authorized("Bearer other!", "secret"), false);
  assert.equal(authorized("Bearer secret", "secret"), true);
});

test("renderer only accepts one exact snapshot on the configured report origin", () => {
  assert.equal(reportURL(valid, origin).href, valid);
  for (const value of [
    valid.replace(origin, "http://127.0.0.1"),
    valid.replace(origin, "https://external.example"),
    valid.replace("/report/VCB", "/api/private"),
    valid + "&snapshot=" + "b".repeat(32),
    valid + "&redirect=https://external.example",
    valid + "#fragment",
    valid.replace("render=1", "render=0"),
    valid.replace("a".repeat(32), "../.env"),
    null,
  ]) assert.throws(() => reportURL(value, origin));
});
