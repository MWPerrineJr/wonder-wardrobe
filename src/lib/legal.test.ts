import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { renewalDisclosure } from "./legal.ts";

describe("renewalDisclosure", () => {
  it("states the renewal term, price and no-refund rule", () => {
    const text = renewalDisclosure({
      cycle: "yearly",
      priceLabel: "$1,000 / year",
      trialDaysLeft: 0,
    });
    assert.match(text, /^Your plan renews automatically every year at \$1,000 \/ year/);
    assert.match(text, /non-refundable/);
    assert.match(text, /total follows the number of barbers taking bookings/);
    assert.match(text, /deleted 30 days later/);
  });

  it("explains the trial when days are left", () => {
    const text = renewalDisclosure({
      cycle: "monthly",
      priceLabel: "$120 / month",
      trialDaysLeft: 1,
    });
    assert.match(text, /free trial \(1 day left\)/);
    assert.match(text, /every month at \$120 \/ month/);
  });
});
