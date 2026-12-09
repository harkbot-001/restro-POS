import { beforeEach, describe, expect, it, vi } from "vitest";

import type { User } from "@/generated/prisma/client";

vi.mock("@/lib/firebase-auth", () => ({
  FB_AUTH_ERROR: "FB_AUTH_ERROR",
  verifyFirebaseIdToken: vi.fn(),
}));
vi.mock("@/repositories/user.repository", () => ({
  findUserByPhone: vi.fn(),
  resetPinCounters: vi.fn(),
}));

import { findUserByPhone, resetPinCounters } from "@/repositories/user.repository";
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
    vi.mocked(firebaseAuthModule.verifyFirebaseIdToken).mockResolvedValue({
      phone: PHONE,
    });
  });

  it("verifies the Firebase ID token and returns the registered user's id", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(makeUser());

    expect(await verifyFirebase("fake-id-token")).toBe("usr_1");
    expect(findUserByPhone).toHaveBeenCalledWith(PHONE);
    expect(resetPinCounters).not.toHaveBeenCalled();
  });

  it("rejects a verified phone that isn't registered (no self sign-up)", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(null);

    await expect(verifyFirebase("fake-id-token")).rejects.toThrow(
      OTP_USER_NOT_FOUND,
    );
  });

  it("rejects a suspended user", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(
      makeUser({ suspendedAt: new Date() }),
    );

    await expect(verifyFirebase("fake-id-token")).rejects.toThrow(
      OTP_USER_NOT_FOUND,
    );
  });

  it("clears a PIN lockout after a successful OTP sign-in", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(
      makeUser({ pinFailedAttempts: 5, pinLockedUntil: new Date(Date.now() + 60_000) }),
    );

    await verifyFirebase("fake-id-token");

    expect(resetPinCounters).toHaveBeenCalledWith("usr_1");
  });

  it("surfaces Firebase auth errors", async () => {
    vi.mocked(firebaseAuthModule.verifyFirebaseIdToken).mockRejectedValue(
      new Error(FB_AUTH_ERROR),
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

  it("rejects an unregistered phone before any SMS is sent", async () => {
    vi.mocked(findUserByPhone).mockResolvedValue(null);

    await expect(startLogin(PHONE)).rejects.toThrow(OTP_USER_NOT_FOUND);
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
