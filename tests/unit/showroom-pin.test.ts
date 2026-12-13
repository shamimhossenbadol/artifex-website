import { beforeEach, describe, expect, it, vi } from "vitest";
import { hashPassword } from "@/lib/auth/password";
import { signSessionToken } from "@/lib/auth/session-token";
import {
  SHOWROOM_COOKIE,
  SHOWROOM_UNLOCK_SECONDS,
  isPinLockedOut,
  signUnlockToken,
  unlockCookieOptions,
  verifyUnlockToken,
  weakPinReason,
} from "@/lib/auth/showroom-pin";
import { setPinSchema } from "@/lib/validation/showroom-pin";

const SECRET = "test-secret-that-is-long-enough-for-hs256-signing";

// --- Mocks for the service: cookies/headers, env and the two repositories ----------------------
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    set: (name: string, value: string) => void jar.set(name, value),
    delete: (opts: { name: string } | string) =>
      void jar.delete(typeof opts === "string" ? opts : opts.name),
  }),
  headers: async () => new Headers({ "cf-connecting-ip": "203.0.113.9" }),
}));
vi.mock("@/lib/env", () => ({
  serverEnv: () => ({ AUTH_SECRET: SECRET, NEXT_PUBLIC_SITE_URL: "https://example.com" }),
}));
const admins = vi.hoisted(() => ({
  findAdminById: vi.fn(),
  countFailures: vi.fn(),
  recordAttempts: vi.fn(),
  clearFailures: vi.fn(),
}));
const pins = vi.hoisted(() => ({ findPinState: vi.fn(), savePinHash: vi.fn() }));
vi.mock("@/server/repositories/admin.repo", () => admins);
vi.mock("@/server/repositories/showroom-pin.repo", () => pins);

const { getShowroomAccess, setShowroomPin, unlockShowroom, lockShowroom } =
  await import("@/server/services/showroom-pin.service");

const ADMIN = { id: 7, email: "owner@example.com", name: "Owner", mustChangePassword: false };
const PIN = "482917";

describe("PIN rules (ADR-143)", () => {
  it("needs exactly six digits", () => {
    expect(weakPinReason("12345")).toMatch(/6 digits/);
    expect(weakPinReason("12a456")).toMatch(/6 digits/);
    expect(weakPinReason(PIN)).toBeNull();
  });

  it("rejects repeated digits and straight runs", () => {
    expect(weakPinReason("000000")).toMatch(/same digit/);
    expect(weakPinReason("123456")).toMatch(/run/);
    expect(weakPinReason("987654")).toMatch(/run/);
    expect(weakPinReason("135790")).toBeNull();
  });

  it("locks out after 5 wrong PINs per admin or 20 per IP", () => {
    expect(isPinLockedOut({ admin: 4, ip: 19 })).toBe(false);
    expect(isPinLockedOut({ admin: 5, ip: 0 })).toBe(true);
    expect(isPinLockedOut({ admin: 0, ip: 20 })).toBe(true);
  });

  it("checks that the two new PINs match", () => {
    const base = { currentPin: "", adminPassword: "pw", newPin: PIN };
    expect(setPinSchema.safeParse({ ...base, confirmPin: PIN }).success).toBe(true);
    expect(setPinSchema.safeParse({ ...base, confirmPin: "111222" }).success).toBe(false);
  });
});

describe("unlock token (ADR-143)", () => {
  const claims = { adminId: 7, sessionVersion: 3, pinVersion: 2 };

  it("round-trips its claims", async () => {
    const token = await signUnlockToken(claims, SECRET);
    expect(await verifyUnlockToken(token, SECRET)).toEqual(claims);
  });

  it("expires after 8 hours", async () => {
    const past = Math.floor(Date.now() / 1000) - SHOWROOM_UNLOCK_SECONDS - 5;
    expect(await verifyUnlockToken(await signUnlockToken(claims, SECRET, past), SECRET)).toBeNull();
  });

  it("refuses a wrong secret and the admin session token", async () => {
    expect(
      await verifyUnlockToken(await signUnlockToken(claims, SECRET), "x".repeat(48)),
    ).toBeNull();
    const session = await signSessionToken(
      { adminId: 7, sessionVersion: 3, mustChangePassword: false },
      SECRET,
    );
    expect(await verifyUnlockToken(session, SECRET)).toBeNull();
  });

  it("is a browser-session cookie on admin paths only", () => {
    const options = unlockCookieOptions("https://example.com");
    expect(options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: "strict",
      path: "/admin",
    });
    expect(options).not.toHaveProperty("maxAge");
  });
});

describe("Showroom PIN service (ADR-143)", () => {
  let hash: string;

  beforeEach(async () => {
    jar.clear();
    vi.clearAllMocks();
    hash ??= await hashPassword(PIN);
    admins.findAdminById.mockResolvedValue({ id: 7, sessionVersion: 3, passwordHash: hash });
    admins.countFailures.mockResolvedValue(0);
    pins.findPinState.mockResolvedValue({ hash, version: 2 });
  });

  it("is unset with no PIN, and locked without the cookie", async () => {
    pins.findPinState.mockResolvedValueOnce({ hash: null, version: 1 });
    expect(await getShowroomAccess(ADMIN)).toBe("unset");
    expect(await getShowroomAccess(ADMIN)).toBe("locked");
  });

  it("unlocks with the right PIN until the PIN version or session changes", async () => {
    expect(await unlockShowroom(ADMIN, PIN)).toEqual({ ok: true });
    expect(jar.has(SHOWROOM_COOKIE)).toBe(true);
    expect(await getShowroomAccess(ADMIN)).toBe("open");

    // Another admin can't use this browser's unlock.
    expect(await getShowroomAccess({ ...ADMIN, id: 8 })).toBe("locked");
    // A PIN change elsewhere (version 3) locks it.
    pins.findPinState.mockResolvedValueOnce({ hash, version: 3 });
    expect(await getShowroomAccess(ADMIN)).toBe("locked");
    // "Log out everywhere" (sessionVersion 4) locks it.
    admins.findAdminById.mockResolvedValueOnce({ id: 7, sessionVersion: 4, passwordHash: hash });
    expect(await getShowroomAccess(ADMIN)).toBe("locked");

    await lockShowroom();
    expect(await getShowroomAccess(ADMIN)).toBe("locked");
  });

  it("records a wrong PIN and refuses while locked out", async () => {
    expect(await unlockShowroom(ADMIN, "111333")).toMatchObject({ ok: false, field: "pin" });
    expect(admins.recordAttempts).toHaveBeenCalledWith(
      ["showroom:admin:7", "showroom:ip:203.0.113.9"],
      false,
    );
    expect(jar.has(SHOWROOM_COOKIE)).toBe(false);

    admins.countFailures.mockResolvedValueOnce(5);
    const locked = await unlockShowroom(ADMIN, PIN);
    expect(locked).toMatchObject({ ok: false, error: expect.stringMatching(/Too many/) });
  });

  it("sets the first PIN only with the admin's password", async () => {
    pins.findPinState.mockResolvedValue({ hash: null, version: 1 });
    admins.findAdminById.mockResolvedValue({ id: 7, sessionVersion: 3, passwordHash: hash });
    const wrong = await setShowroomPin(ADMIN, {
      currentPin: null,
      adminPassword: "nope",
      newPin: "135790",
    });
    expect(wrong).toMatchObject({ ok: false, field: "adminPassword" });

    pins.savePinHash.mockResolvedValue(2);
    // The mocked admin "password hash" is the PIN's hash, so the PIN works as the password here.
    const ok = await setShowroomPin(ADMIN, {
      currentPin: null,
      adminPassword: PIN,
      newPin: "135790",
    });
    expect(ok).toEqual({ ok: true });
    expect(pins.savePinHash).toHaveBeenCalledWith(expect.stringMatching(/^\$2/), null);
    expect(jar.has(SHOWROOM_COOKIE)).toBe(true);
  });

  it("changes the PIN only with the current PIN, and refuses weak ones", async () => {
    expect(
      await setShowroomPin(ADMIN, { currentPin: null, adminPassword: null, newPin: "123456" }),
    ).toMatchObject({ ok: false, field: "newPin" });
    expect(
      await setShowroomPin(ADMIN, { currentPin: "999111", adminPassword: null, newPin: "135790" }),
    ).toMatchObject({ ok: false, field: "currentPin" });

    pins.savePinHash.mockResolvedValue(3);
    expect(
      await setShowroomPin(ADMIN, { currentPin: PIN, adminPassword: null, newPin: "135790" }),
    ).toEqual({ ok: true });
    expect(pins.savePinHash).toHaveBeenCalledWith(expect.stringMatching(/^\$2/), hash);
  });
});
