import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  clientTypesAmount,
  normalizePaymentLink,
  payTo,
  paymentLinkFor,
  type PaymentApp,
} from "./payment-links.ts";

describe("normalizePaymentLink", () => {
  const accepted: [PaymentApp, string, string][] = [
    ["cash_app", "$thecut", "https://cash.app/$thecut"],
    ["cash_app", " thecut ", "https://cash.app/$thecut"],
    ["cash_app", "https://cash.app/$thecut", "https://cash.app/$thecut"],
    ["cash_app", "http://www.cash.app/$thecut/25?note=x", "https://cash.app/$thecut"],
    ["venmo", "@The-Cut", "https://venmo.com/The-Cut"],
    ["venmo", "https://venmo.com/u/The-Cut", "https://venmo.com/The-Cut"],
    ["venmo", "venmo.com/The-Cut?txn=charge&amount=900", "https://venmo.com/The-Cut"],
    ["paypal", "thecut", "https://paypal.me/thecut"],
    ["paypal", "PayPal.Me/thecut/25", "https://paypal.me/thecut"],
    ["paypal", "https://www.paypal.com/paypalme/thecut", "https://paypal.me/thecut"],
    ["square", "https://square.link/u/AbC123", "https://square.link/u/AbC123"],
    [
      "square",
      "checkout.square.site/buy/X1?src=sheet",
      "https://checkout.square.site/buy/X1?src=sheet",
    ],
  ];
  for (const [app, typed, saved] of accepted) {
    it(`saves ${typed} for ${app}`, () => assert.equal(normalizePaymentLink(app, typed), saved));
  }

  it("treats an empty box as no link", () => {
    assert.equal(normalizePaymentLink("venmo", "  "), null);
  });

  const refused: [PaymentApp, string][] = [
    ["cash_app", "https://evil.example/$thecut"],
    ["cash_app", "https://cash.app.evil.example/$thecut"],
    ["cash_app", "https://cash.app@evil.example/$thecut"],
    ["cash_app", "https://evil.example/https://cash.app/$thecut"],
    ["cash_app", "https://venmo.com/thecut"],
    ["cash_app", "https://cash.app/app/FRIENDS"],
    ["cash_app", "javascript:alert(1)"],
    ["cash_app", "two words"],
    ["venmo", "https://venmo.com/code?user_id=123"],
    ["venmo", "https://venmo.com/"],
    ["paypal", "https://www.paypal.com/signin"],
    ["paypal", "https://notpaypal.me/thecut"],
    ["square", "thecut"],
    ["square", "https://squareup.com/"],
    ["square", "https://evilsquare.site/buy/X1"],
    ["square", "https://name:pass@square.link/u/AbC123"],
    ["square", "https://square.link:8443/u/AbC123"],
    ["square", `https://square.link/u/${"a".repeat(300)}`],
  ];
  for (const [app, typed] of refused) {
    it(`refuses ${typed.slice(0, 60)} for ${app}`, () => {
      assert.throws(() => normalizePaymentLink(app, typed), /^Error: (Use|Paste|That link)/);
    });
  }
});

describe("paymentLinkFor", () => {
  it("asks for the amount where the company's links can", () => {
    assert.equal(
      paymentLinkFor("paypal", "https://paypal.me/thecut", 123_400),
      "https://paypal.me/thecut/1234.00USD",
    );
    assert.equal(
      paymentLinkFor("venmo", "https://venmo.com/The-Cut", 4_500),
      "https://venmo.com/The-Cut?txn=pay&amount=45.00",
    );
  });

  it("leaves Cash App and Square links as they are: the client types the amount", () => {
    for (const [app, link] of [
      ["cash_app", "https://cash.app/$thecut"],
      ["square", "https://square.link/u/A"],
    ] as const) {
      assert.equal(paymentLinkFor(app, link, 4_500), link);
      assert.equal(clientTypesAmount(app), true);
    }
    assert.equal(clientTypesAmount("venmo"), false);
    assert.equal(clientTypesAmount("paypal"), false);
  });
});

it("payTo names the account the way its company does", () => {
  assert.equal(payTo("cash_app", "https://cash.app/$thecut"), "$thecut");
  assert.equal(payTo("venmo", "https://venmo.com/The-Cut"), "@The-Cut");
  assert.equal(payTo("paypal", "https://paypal.me/thecut"), "paypal.me/thecut");
  assert.equal(payTo("square", "https://square.link/u/A?x=1"), "square.link/u/A");
});
