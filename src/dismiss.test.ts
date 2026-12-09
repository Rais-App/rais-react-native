import assert from "node:assert/strict";
import { test } from "node:test";
import { dismissThrough } from "./dismiss";

test("dismissRaisCheckout asks the native module to close the checkout, once", () => {
  let calls = 0;
  dismissThrough({ dismissCheckout: () => { calls += 1; } });
  assert.equal(calls, 1);
});

test("dismissRaisCheckout does nothing without the native module (Expo Go) or with a native build older than 1.2.0", () => {
  assert.doesNotThrow(() => dismissThrough(null));
  assert.doesNotThrow(() => dismissThrough(undefined));
  assert.doesNotThrow(() => dismissThrough({}));
  assert.doesNotThrow(() => dismissThrough({ dismissCheckout: "not a function" as never }));
});
