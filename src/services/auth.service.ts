import type { User } from "@/generated/prisma/client";
import { FB_AUTH_ERROR, verifyFirebaseIdToken } from "@/lib/firebase-auth";
import { findUserByPhone, resetPinCounters } from "@/repositories/user.repository";

export const OTP_USER_NOT_FOUND = "OTP_USER_NOT_FOUND";
export { FB_AUTH_ERROR };

/**
 * Only a registered, active (non-suspended, non-deleted) user may sign in.
 * Managers are created by an admin when a restaurant is onboarded — a verified
 * phone alone must never mint a new MANAGER account.
 */
const findEligibleUser = async (phone: string): Promise<User> => {
  const user = await findUserByPhone(phone);
  if (!user || user.deletedAt || user.suspendedAt || !user.isActive) {
    throw new Error(OTP_USER_NOT_FOUND);
  }
  return user;
};

/**
 * Verify a Firebase ID token (issued after the client confirmed the SMS code)
 * and return the matching user's id. Unregistered phones are rejected.
 * A successful OTP sign-in also clears any PIN lockout.
 */
export const verifyFirebase = async (idToken: string): Promise<string> => {
  const { phone } = await verifyFirebaseIdToken(idToken);
  const user = await findEligibleUser(phone);
  if (user.pinFailedAttempts > 0 || user.pinLockedUntil) {
    await resetPinCounters(user.id);
  }
  return user.id;
};

/**
 * Decide the login method after the phone step.
 * - Registered user with a usable PIN (set and not locked out) → "pin".
 * - Registered user without a PIN, or locked out → "otp" (client sends the SMS via Firebase).
 * Throws OTP_USER_NOT_FOUND for unknown, suspended, deleted or inactive users,
 * so no SMS is ever sent to an unregistered number.
 */
export const startLogin = async (phone: string): Promise<"pin" | "otp"> => {
  const user = await findEligibleUser(phone);
  const locked = user.pinLockedUntil
    ? user.pinLockedUntil.getTime() > Date.now()
    : false;
  if (user.pinHash && !locked) {
    return "pin";
  }
  return "otp";
};
