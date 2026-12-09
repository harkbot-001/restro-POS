import { beforeEach, describe, expect, it, vi } from "vitest";

import type { User } from "@/generated/prisma/client";

vi.mock("@/lib/firebase-auth", () => ({
  verifyFirebaseIdToken: vi.fn(),
  findOrCreateUserByPhone: vi.fn(),
}));
vi.mock("@/repositories/user.repository", () => ({
  findUserByPhone: vi.fn(),
  resetPinCounters: vi.fn(),
}));

import { findUserByPhone } from "@/repositories/user.repository";
import {
  FB_AUTH_ERROR,
  OTP_USER_NOT_FOUND,
  startLogin,
  verifyFirebase,
} from "./auth.service";

const PHONE = "+919876543210";

const makeUser = (overrides: Partial<User> = {}): User => ({
  id: "usr_1",
  phone: PHONE,
  phoneVerifiedAt: new Date("2026-01-01T00:00:00.000Z"),
  email: null,
  emailVerifiedAt: null,
  name: null,
  role: "MANAGER",
  isActive: true,
  suspendedAt: null,
  deletedAt: null,
  pinHash: null,
  pinUpdatedAt: null,
  pinFailedAttempts: 0,
  pinLockedUntil: null,
  createdAt: new Date("2026-01-01T00:00:00.000Z"),
  updatedAt: new Date("2026-01-01T00:00:00.000Z"),
  ...overrides,
});

const firebaseAuthModule = await import("@/lib/firebase-auth");

describe("verifyFirebase", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("verifies the Firebase ID token and returns the user id", async () => {
    vi.mocked(firebaseAuthModule.verifyFirebaseIdToken).mockResolvedValue({
      phone: PHONE,
    });
    vi.mocked(firebaseAuthModule.findOrCreateUserByPhone).mockResolvedValue(
      "usr_1",
    );

    const userId = await verifyFirebase("fake-id-token");

    expect(userId).toBe("usr_1");
  });

  it("creates a new user when the phone is not yet registered", async () => {
    vi.mocked(firebaseAuthModule.verifyFirebaseIdToken).mockResolvedValue({
      phone: "+919999999999",
    });
    vi.mocked(firebaseAuthModule.findOrCreateUserByPhone).mockResolvedValue(
      "usr_new",
    );

    const userId = await verifyFirebase("fake-id-token");

    expect(userId).toBe("usr_new");
  });

  it("surfaces Firebase auth errors", async () => {
    vi.mocked(firebaseAuthModule.verifyFirebaseIdToken).mockRejectedValue(
      new Error("Invalid ID token"),
    );

    await expect(verifyFirebase("bad-token")).rejects.toThrow(FB_AUTH_ERROR);
  });
});

describe("startLogin", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("routes to PIN when the phone has a usable pin (not locked)", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(
      makeUser({ pinHash: "scrypt$aa$bb" }),
    );

    expect(await startLogin(PHONE)).toBe("pin");
  });

  it("routes to OTP when no pin is set", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(makeUser());

    expect(await startLogin(PHONE)).toBe("otp");
  });

  it("routes to OTP when the pin is locked", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(
      makeUser({
        pinHash: "scrypt$aa$bb",
        pinLockedUntil: new Date(Date.now() + 60_000),
      }),
    );

    expect(await startLogin(PHONE)).toBe("otp");
  });

  it("routes to OTP for an unregistered phone (account will be created)", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(null);

    expect(await startLogin(PHONE)).toBe("otp");
  });

  it("rejects a suspended user", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(
      makeUser({ suspendedAt: new Date() }),
    );

    await expect(startLogin(PHONE)).rejects.toThrow(OTP_USER_NOT_FOUND);
  });

  it("rejects an inactive user", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(
      makeUser({ isActive: false }),
    );

    await expect(startLogin(PHONE)).rejects.toThrow(OTP_USER_NOT_FOUND);
  });
});
