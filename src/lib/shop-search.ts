import { z } from "zod";

// A missing or non-string slug means "no slug", so /shop shows the list instead of an error (R23).
export const shopSearchSchema = z.object({
  slug: z.string().optional().catch(undefined),
});
