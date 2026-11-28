import { test } from "node:test";
import assert from "node:assert/strict";
import { reportURL } from "./policy.mjs";
const origin = "http://127.0.0.1:3000";
const path = "/report/VCB?snapshot=" + "a".repeat(32) + "&render=1";
test("only report snapshots at the configured origin can render", () => {
  assert.equal(reportURL(origin + path, origin), origin + path);
  for (const value of ["https://evil.test" + path, origin + "/nguon", origin + path + "&url=file:///etc/passwd", origin + path.replace("a".repeat(32), "../env"), origin.replace("http://", "http://x:y@") + path]) {
    assert.throws(() => reportURL(value, origin));
  }
});
