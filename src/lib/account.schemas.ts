import { z } from "zod";

import { DELETE_CONFIRMATION_WORD, isDeletionConfirmed } from "./account-deletion.ts";

export const UpdateProfileInput = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(80).nullable().optional(),
  avatar_url: z.string().trim().url().max(500).nullable().optional().or(z.literal("")),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[+()\d\s.-]*$/, "Phone can only contain digits and + ( ) - . spaces")
    .nullable()
    .optional(),
});

export const DeleteAccountInput = z
  .object({ confirmation: z.string() })
  .refine((d) => isDeletionConfirmed(d.confirmation), {
    message: `Type ${DELETE_CONFIRMATION_WORD} to confirm`,
  });
