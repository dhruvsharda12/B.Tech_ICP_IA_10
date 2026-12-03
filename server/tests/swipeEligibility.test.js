import test from "node:test";
import assert from "node:assert/strict";
import { assertProfileCanSwipe } from "../src/utils/swipeEligibility.js";

test("a profile at exactly 60 percent can swipe", () => {
  assert.doesNotThrow(() => assertProfileCanSwipe({ completeness: 60 }));
});

test("a profile below 60 percent cannot swipe", () => {
  assert.throws(
    () => assertProfileCanSwipe({ completeness: 59 }),
    (error) => error.code === "PROFILE_INCOMPLETE" && error.statusCode === 403
  );
});

test("a missing profile is not eligible to swipe", () => {
  assert.throws(() => assertProfileCanSwipe(null), { code: "PROFILE_INCOMPLETE" });
});
