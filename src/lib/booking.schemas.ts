import { z } from "zod";

export const CreateBookingInput = z.object({
  shopId: z.string().uuid(),
  serviceId: z.string().uuid(),
  providerId: z.string().uuid().nullable().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  customerName: z.string().trim().min(2, "Enter your full name").max(80),
  customerPhone: z
    .string()
    .trim()
    .min(7, "Enter a valid phone number")
    .max(30)
    .regex(/^[+()\d\s.-]+$/, "Phone can only contain digits and + ( ) - . spaces"),
  notes: z.string().trim().max(500).optional().nullable(),
  returnUrl: z.string().max(2048).optional(),
});
