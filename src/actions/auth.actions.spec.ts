import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin-auth", () => ({
  getAdminContextOrNull: vi.fn(),
}));
vi.mock("@/lib/manager-auth", () => ({
  getManagerContextOrNull: vi.fn(),
}));
vi.mock("@/lib/staff-auth", () => ({
  getStaffContextOrNull: vi.fn(),
}));
vi.mock("@/services/auth.service", () => ({
  verifyFirebase: vi.fn(),
}));
vi.mock("@/lib/session", () => ({
  createSession: vi.fn(),
  destroySession: vi.fn(),
  getSession: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: vi.fn(() => {
    throw new Error("NEXT_REDIRECT");
  }),
}));

import { createSession, destroySession } from "@/lib/session";
import { verifyFirebase } from "@/services/auth.service";
import { logoutAction, verifyFirebaseAction } from "./auth.actions";

const ID_TOKEN = "fake-firebase-id-token";

describe("verifyFirebaseAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("verifies the Firebase ID token and creates a session", async () => {
    vi.mocked(verifyFirebase).mockResolvedValue("usr_1");

    const result = await verifyFirebaseAction({ idToken: ID_TOKEN });

    expect(result.success).toBe(true);
    expect(verifyFirebase).toHaveBeenCalledWith(ID_TOKEN);
    expect(createSession).toHaveBeenCalledWith("usr_1");
  });

  it("rejects a missing id token with field errors", async () => {
    const result = await verifyFirebaseAction({ idToken: "" });

    expect(result.success).toBe(false);
    expect(result.fieldErrors?.idToken).toBeDefined();
    expect(verifyFirebase).not.toHaveBeenCalled();
  });

  it("surfaces a verify failure as an error", async () => {
    vi.mocked(verifyFirebase).mockRejectedValue(new Error("FB_AUTH_ERROR"));

    const result = await verifyFirebaseAction({ idToken: ID_TOKEN });

    expect(result.success).toBe(false);
    expect(result.error).toBe("FB_AUTH_ERROR");
    expect(createSession).not.toHaveBeenCalled();
  });
});

describe("logoutAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("destroys the session and redirects", async () => {
    await expect(logoutAction()).rejects.toThrow("NEXT_REDIRECT");
    expect(destroySession).toHaveBeenCalled();
  });
});

describe("logoutAction", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("destroys the session and redirects", async () => {
    await expect(logoutAction()).rejects.toThrow("NEXT_REDIRECT");
    expect(destroySession).toHaveBeenCalled();
  });
});
