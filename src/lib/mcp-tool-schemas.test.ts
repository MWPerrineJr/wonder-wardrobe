import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { z } from "zod";

import {
  listShopBookingsInput,
  listShopFeedbackInput,
  listShopServicesInput,
  updateFeedbackStatusInput,
} from "./mcp-tool-schemas.ts";

// Spec R24: each tool's arguments are checked against its zod shape before it runs.

const SHOP_ID = "3f2b8c1e-9d4a-4b6f-8e2a-1c5d7f9a0b3e";

function accepts(shape: z.ZodRawShape, args: unknown) {
  const result = z.object(shape).safeParse(args);
  assert.equal(result.success, true, JSON.stringify(result.error?.issues));
}

function refuses(shape: z.ZodRawShape, args: unknown) {
  assert.equal(z.object(shape).safeParse(args).success, false, JSON.stringify(args));
}

describe("list_shop_services arguments", () => {
  it("accepts a shop id", () => {
    accepts(listShopServicesInput, { shop_id: SHOP_ID });
  });

  it("refuses a shop id that isn't a uuid, or none", () => {
    refuses(listShopServicesInput, { shop_id: "corner-cuts" });
    refuses(listShopServicesInput, {});
  });
});

describe("list_shop_bookings arguments", () => {
  it("accepts a shop id alone, or with a range and a limit", () => {
    accepts(listShopBookingsInput, { shop_id: SHOP_ID });
    accepts(listShopBookingsInput, {
      shop_id: SHOP_ID,
      from: "2026-12-01T00:00:00Z",
      to: "2026-12-31T23:59:59.999Z",
      limit: 200,
    });
  });

  it("refuses a limit outside 1 to 200", () => {
    refuses(listShopBookingsInput, { shop_id: SHOP_ID, limit: 201 });
    refuses(listShopBookingsInput, { shop_id: SHOP_ID, limit: 0 });
    refuses(listShopBookingsInput, { shop_id: SHOP_ID, limit: 2.5 });
  });

  it("refuses a range that isn't a UTC timestamp", () => {
    refuses(listShopBookingsInput, { shop_id: SHOP_ID, from: "2026-12-01" });
    refuses(listShopBookingsInput, { shop_id: SHOP_ID, to: "2026-12-31T23:59:59+01:00" });
  });

  it("refuses a shop id that isn't a uuid", () => {
    refuses(listShopBookingsInput, { shop_id: "corner-cuts" });
  });
});

describe("list_shop_feedback arguments", () => {
  it("accepts a shop id alone, or with every filter", () => {
    accepts(listShopFeedbackInput, { shop_id: SHOP_ID });
    accepts(listShopFeedbackInput, {
      shop_id: SHOP_ID,
      status: "new",
      sentiment: "very_negative",
      urgency: "high",
      limit: 1,
      include_held_back: true,
    });
  });

  it("refuses values outside the fixed lists", () => {
    refuses(listShopFeedbackInput, { shop_id: SHOP_ID, status: "deleted" });
    refuses(listShopFeedbackInput, { shop_id: SHOP_ID, sentiment: "angry" });
    refuses(listShopFeedbackInput, { shop_id: SHOP_ID, urgency: "urgent" });
  });

  it("refuses a limit over 200 and a non-boolean include_held_back", () => {
    refuses(listShopFeedbackInput, { shop_id: SHOP_ID, limit: 201 });
    refuses(listShopFeedbackInput, { shop_id: SHOP_ID, include_held_back: "yes" });
  });
});

describe("update_feedback_status arguments", () => {
  it("accepts a row id and a status", () => {
    accepts(updateFeedbackStatusInput, { id: SHOP_ID, status: "archived" });
  });

  it("refuses a missing or unknown status, and a bad id", () => {
    refuses(updateFeedbackStatusInput, { id: SHOP_ID });
    refuses(updateFeedbackStatusInput, { id: SHOP_ID, status: "deleted" });
    refuses(updateFeedbackStatusInput, { id: "42", status: "reviewed" });
  });
});
