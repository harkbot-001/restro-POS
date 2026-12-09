import type { User } from "@/generated/prisma/client";
import { verifyFirebaseIdToken, findOrCreateUserByPhone } from "@/lib/firebase-auth";
import { findUserByPhone } from "@/repositories/user.repository";

export const OTP_USER_NOT_FOUND = "OTP_USER_NOT_FOUND";
export const FB_AUTH_ERROR = "FB_AUTH_ERROR";

/**
 * Resolve a user by phone for login routing.
 * Returns the user if found and active; returns null if the phone isn't
 * registered yet (Firebase will create the account on OTP verification).
 * Throws for suspended/deleted/inactive users.
 */
const findEligibleUser = async (phone: string): Promise<User | null> => {
  const user = await findUserByPhone(phone);
  if (!user) {
    return null;
  }
  if (user.deletedAt || user.suspendedAt || !user.isActive) {
    throw new Error(OTP_USER_NOT_FOUND);
  }
  return user;
};

/**
 * Verify a Firebase ID token and return the user's id.
 * If the phone isn't registered yet, a new User is created.
 */
export const verifyFirebase = async (idToken: string): Promise<string> => {
  try {
    const { phone } = await verifyFirebaseIdToken(idToken);
    return findOrCreateUserByPhone(phone);
  } catch {
    throw new Error(FB_AUTH_ERROR);
  }
};

/**
 * Decide the login method after the phone step.
 * - If the user exists with a usable PIN (set and not locked out) → "pin".
 * - Otherwise (new user or no PIN) → "otp" (Firebase handles SMS and account creation).
 * Throws if the phone belongs to a suspended/deleted/inactive user.
 */
export const startLogin = async (phone: string): Promise<"pin" | "otp"> => {
  const user = await findEligibleUser(phone);
  if (!user) {
    return "otp";
  }
  const locked = user.pinLockedUntil
    ? user.pinLockedUntil.getTime() > Date.now()
    : false;
  if (user.pinHash && !locked) {
    return "pin";
  }
  return "otp";
};
