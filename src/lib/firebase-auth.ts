import { getFirebaseAdminAuth } from "@/lib/firebase-admin";

export const FB_AUTH_ERROR = "FB_AUTH_ERROR";

/**
 * Verify a Firebase ID token from the client and return the verified phone
 * number (E.164). Throws FB_AUTH_ERROR if the token is invalid or has no phone.
 */
export const verifyFirebaseIdToken = async (
  idToken: string,
): Promise<{ phone: string }> => {
  let phone: string | undefined;
  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(idToken);
    phone = decoded.phone_number;
  } catch (error) {
    console.error("[firebase] verifyIdToken failed:", error);
    throw new Error(FB_AUTH_ERROR);
  }
  if (!phone) {
    throw new Error(FB_AUTH_ERROR);
  }
  return { phone };
};
