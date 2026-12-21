import { z } from "zod";

export const SubmitSurveyFeedbackInput = z.object({
  token: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  message: z.string().trim().min(5, "Tell us a little more").max(2000),
});
