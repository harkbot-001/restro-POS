"use client";

import { initializeApp, getApps, type FirebaseApp } from "firebase/app";
import {
  getAuth,
  type Auth,
  signInWithPhoneNumber,
  RecaptchaVerifier,
} from "firebase/auth";

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

const initFirebaseClient = (): { app: FirebaseApp; auth: Auth } => {
  if (app && auth) {
    return { app, auth };
  }

  const apiKey = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
  const authDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;

  if (!apiKey || !authDomain || !projectId) {
    throw new Error(
      "Firebase client config is not set. Add NEXT_PUBLIC_FIREBASE_API_KEY, NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN, and NEXT_PUBLIC_FIREBASE_PROJECT_ID to your .env file.",
    );
  }

  if (getApps().length === 0) {
    app = initializeApp({
      apiKey,
      authDomain,
      projectId,
    });
  } else {
    app = getApps()[0];
  }
  auth = getAuth(app);

  return { app, auth };
};

export { initFirebaseClient, signInWithPhoneNumber, RecaptchaVerifier };

export const getFirebaseAuth = (): Auth => {
  if (typeof window === "undefined") {
    throw new Error("getFirebaseAuth can only be called in the browser.");
  }
  if (!auth) {
    initFirebaseClient();
  }
  if (!auth) {
    throw new Error("Firebase auth not initialized.");
  }
  return auth;
};
