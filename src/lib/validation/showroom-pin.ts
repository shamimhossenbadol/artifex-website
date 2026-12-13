// Zod schemas for the Showroom PIN (ADR-143). Strength rules live in lib/auth/showroom-pin.
import { z } from "zod";

const pin = (label: string) =>
  z
    .string()
    .trim()
    .regex(/^\d{6}$/, `${label} must be exactly 6 digits`);

export const unlockSchema = z.object({ pin: pin("The PIN") });

/** First PIN: new + confirm + the admin's own password. Change: current + new + confirm. */
export const setPinSchema = z
  .object({
    currentPin: z
      .string()
      .trim()
      .optional()
      .transform((v) => v || null)
      .refine((v) => v === null || /^\d{6}$/.test(v), "The current PIN must be exactly 6 digits"),
    adminPassword: z
      .string()
      .max(200)
      .optional()
      .transform((v) => v || null),
    newPin: pin("The new PIN"),
    confirmPin: z.string().trim(),
  })
  .refine((v) => v.newPin === v.confirmPin, {
    message: "The two PINs don't match",
    path: ["confirmPin"],
  });
