import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { shopSearchSchema } from "./shop-search.ts";

// Spec R23: /shop?slug=<slug> redirects; a missing or non-string slug shows the list.

describe("/shop search params", () => {
  it("keeps a string slug", () => {
    assert.equal(shopSearchSchema.parse({ slug: "a-shop" }).slug, "a-shop");
  });

  it("gives no slug when it is missing", () => {
    assert.equal(shopSearchSchema.parse({}).slug, undefined);
  });

  it("gives no slug for a number", () => {
    assert.equal(shopSearchSchema.parse({ slug: 123 }).slug, undefined);
  });

  it("gives no slug for a list", () => {
    assert.equal(shopSearchSchema.parse({ slug: ["a"] }).slug, undefined);
  });

  it("never refuses the search params", () => {
    for (const search of [{}, { slug: 123 }, { slug: ["a"] }, { slug: null }, { other: "x" }]) {
      assert.equal(shopSearchSchema.safeParse(search).success, true, JSON.stringify(search));
    }
  });
});
