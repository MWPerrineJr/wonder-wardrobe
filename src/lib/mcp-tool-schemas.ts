import { z } from "zod";

// The `inputSchema` shapes of the MCP tools that take arguments, kept here so
// unit tests can load them without the MCP runtime.

export const listShopServicesInput = {
  shop_id: z.string().uuid().describe("The shop UUID (from list_my_shops)."),
};

export const listShopBookingsInput = {
  shop_id: z.string().uuid().describe("The shop UUID."),
  from: z.string().datetime().optional().describe("ISO timestamp lower bound (starts_at >= from)."),
  to: z.string().datetime().optional().describe("ISO timestamp upper bound (starts_at <= to)."),
  limit: z.number().int().min(1).max(200).optional().describe("Max rows to return (default 50)."),
};

export const listShopFeedbackInput = {
  shop_id: z.string().uuid().describe("The shop UUID."),
  status: z.enum(["new", "reviewed", "responded", "archived"]).optional(),
  sentiment: z
    .enum(["very_positive", "positive", "neutral", "negative", "very_negative"])
    .optional(),
  urgency: z.enum(["low", "medium", "high"]).optional(),
  limit: z.number().int().min(1).max(200).optional(),
  include_held_back: z
    .boolean()
    .optional()
    .describe("Include reviews held back as possibly fake. Default false."),
};

export const updateFeedbackStatusInput = {
  id: z.string().uuid().describe("The customer_feedback row UUID."),
  status: z.enum(["new", "reviewed", "responded", "archived"]),
};
