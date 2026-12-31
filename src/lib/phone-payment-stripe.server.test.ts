import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { refundRepeatKey } from "./phone-payment-stripe.server.ts";

const NOW = Date.parse("2026-12-31T18:00:01Z");

describe("refundRepeatKey", () => {
  it("is the same for two requests at the same moment", () => {
    assert.equal(refundRepeatKey("refund-1", 0, NOW), refundRepeatKey("refund-1", 0, NOW + 500));
  });

  it("is new for a later try, because Stripe repeats a refusal for the same key", () => {
    assert.notEqual(
      refundRepeatKey("refund-1", 0, NOW),
      refundRepeatKey("refund-1", 0, NOW + 10_000),
    );
  });

  it("is new at once after a refund that failed", () => {
    assert.notEqual(refundRepeatKey("refund-1", 0, NOW), refundRepeatKey("refund-1", 1, NOW));
  });
});
