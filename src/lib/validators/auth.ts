import { z } from "zod";

import { phoneSchema } from "@/lib/validators/shared";

export const requestOtpSchema = z.object({ phone: phoneSchema });
export type RequestOtpInput = z.infer<typeof requestOtpSchema>;

/** Firebase ID token returned after successful phone + OTP verification client-side. */
export const verifyFirebaseSchema = z.object({
  idToken: z.string().trim().min(1, "Firebase ID token is required"),
});
export type VerifyFirebaseInput = z.infer<typeof verifyFirebaseSchema>;

export const managerPinSchema = z
  .string()
  .trim()
  .regex(/^\d{4,6}$/, "PIN must be 4–6 digits");

export const setPinSchema = z.object({ pin: managerPinSchema });
export type SetPinInput = z.infer<typeof setPinSchema>;

export const verifyPinSchema = z.object({
  phone: phoneSchema,
  pin: managerPinSchema,
});
export type VerifyPinInput = z.infer<typeof verifyPinSchema>;
