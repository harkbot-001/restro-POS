"use server";

import { redirect } from "next/navigation";

import { withValidation } from "@/actions/helpers";
import { createSession, destroySession } from "@/lib/session";
import { verifyFirebaseSchema } from "@/lib/validators/auth";
import { verifyFirebase } from "@/services/auth.service";

export const verifyFirebaseAction = withValidation(
  verifyFirebaseSchema,
  async (data): Promise<void> => {
    const userId = await verifyFirebase(data.idToken);
    await createSession(userId);
  },
);

export const logoutAction = async (): Promise<void> => {
  await destroySession();
  redirect("/login");
};
