import { firebaseAuth } from "@/lib/firebase-admin";
import { findUserByPhone, createUser } from "@/repositories/user.repository";

export const FB_AUTH_ERROR = "FB_AUTH_ERROR";
export const FB_USER_NOT_FOUND = "FB_USER_NOT_FOUND";

/**
 * Verify a Firebase ID token from the client and return the user's phone number.
 * Throws FB_AUTH_ERROR if the token is invalid.
 */
export const verifyFirebaseIdToken = async (
  idToken: string,
): Promise<{ phone: string }> => {
  try {
    const decoded = await firebaseAuth.verifyIdToken(idToken);
    const phone = decoded.phone_number;
    if (!phone) {
      throw new Error(FB_AUTH_ERROR);
    }
    return { phone };
  } catch {
    throw new Error(FB_AUTH_ERROR);
  }
};

/**
 * Find an existing user by phone, or create a new one.
 * Returns the user id.
 */
export const findOrCreateUserByPhone = async (
  phone: string,
): Promise<string> => {
  let user = await findUserByPhone(phone);
  if (!user) {
    user = await createUser({
      phone,
      role: "MANAGER",
      isActive: true,
    });
  }
  if (user.deletedAt || user.suspendedAt || !user.isActive) {
    throw new Error(FB_USER_NOT_FOUND);
  }
  return user.id;
};
