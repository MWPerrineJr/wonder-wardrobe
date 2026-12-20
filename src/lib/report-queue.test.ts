import assert from "node:assert/strict";
import { it } from "node:test";

import { longestWaitingFirst } from "./report-queue.ts";

it("puts shops without a report first, then the oldest report", () => {
  const reports = [
    { shop_id: "fresh", created_at: "2026-12-20T09:00:00Z" },
    { shop_id: "stale", created_at: "2026-12-01T09:00:00Z" },
    { shop_id: "fresh", created_at: "2026-11-01T09:00:00Z" },
  ];
  assert.deepEqual(longestWaitingFirst(["fresh", "stale", "new"], reports), [
    "new",
    "stale",
    "fresh",
  ]);
});

it("lists a shop with two subscriptions once", () => {
  assert.deepEqual(longestWaitingFirst(["a", "a", "b"], []), ["a", "b"]);
});
