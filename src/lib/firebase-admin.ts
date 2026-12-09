import { cert, getApps, initializeApp, type App } from "firebase-admin/app";
import { getAuth, type Auth } from "firebase-admin/auth";

/**
 * Lazily initialise the Firebase Admin SDK on first use. Initialising at import
 * time made every module that (transitively) imports this file crash when the
 * FIREBASE_* env vars were missing — including the PIN login path.
 */
const initFirebaseAdmin = (): App => {
  const existing = getApps()[0];
  if (existing) {
    return existing;
  }

  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Firebase Admin credentials are not set. Add FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, and FIREBASE_PRIVATE_KEY to your .env file.",
    );
  }

  return initializeApp({
    credential: cert({
      projectId,
      clientEmail,
      // Accept both escaped (\n) and real newlines, with or without wrapping quotes.
      privateKey: privateKey.replace(/^"|"$/g, "").replace(/\\n/g, "\n"),
    }),
  });
};

export const getFirebaseAdminAuth = (): Auth => getAuth(initFirebaseAdmin());
