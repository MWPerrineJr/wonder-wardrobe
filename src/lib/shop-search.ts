import { fallback } from "@tanstack/zod-adapter";
import { z } from "zod";

export const shopSearchSchema = z.object({
  slug: fallback(z.string().optional(), undefined).optional(),
});
