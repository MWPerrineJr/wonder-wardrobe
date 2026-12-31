import assert from "node:assert/strict";
import { it } from "node:test";

import { PREVIEW_HOST } from "./payments-mode.ts";
import { shopOriginFrom } from "./site-origin.ts";

const LIVE = "https://thestandingchair.com";
const PREVIEW = `https://${PREVIEW_HOST}`;

it("a test shop's link opens in the preview, the only place its page is shown", () => {
  assert.equal(shopOriginFrom(PREVIEW, true), PREVIEW);
  assert.equal(shopOriginFrom(LIVE, true), PREVIEW);
});

it("a real shop's link is on the live site, also when its owner looks from the preview", () => {
  assert.equal(shopOriginFrom(LIVE, false), LIVE);
  assert.equal(shopOriginFrom(PREVIEW, false), LIVE);
});

it("on a developer's computer, links stay there", () => {
  assert.equal(shopOriginFrom("http://localhost:8080", true), "http://localhost:8080");
  assert.equal(shopOriginFrom("http://127.0.0.1:8080", false), "http://127.0.0.1:8080");
});
