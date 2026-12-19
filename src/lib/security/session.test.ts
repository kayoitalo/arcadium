import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  jar: { get: vi.fn(), set: vi.fn(), delete: vi.fn() },
  sessions: { findUnique: vi.fn(), create: vi.fn(), deleteMany: vi.fn() },
}));
vi.mock("next/headers", () => ({ cookies: async () => mocks.jar }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { appSession: mocks.sessions } }));
import { createSession, currentSession, deleteSession, SESSION_COOKIE, tokenHash } from "./session";

const credential = `scrypt:${"a".repeat(32)}:${"b".repeat(128)}`;
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_USER_ID", "owner");
  vi.stubEnv("AUTH_PASSWORD_HASH", credential);
  mocks.jar.get.mockReturnValue({ value: "a".repeat(64) });
});
afterEach(() => vi.unstubAllEnvs());
const valid = () => ({ userId: "owner", user: { id: "owner" }, credentialVersion: tokenHash(credential), expiresAt: new Date(Date.now() + 60_000) });

describe("database sessions", () => {
  it("rejects missing, malformed and unknown cookies", async () => {
    mocks.jar.get.mockReturnValue(undefined);
    expect(await currentSession()).toBeNull();
    mocks.jar.get.mockReturnValue({ value: "forged" });
    expect(await currentSession()).toBeNull();
    expect(mocks.sessions.findUnique).not.toHaveBeenCalled();
    mocks.jar.get.mockReturnValue({ value: "a".repeat(64) });
    mocks.sessions.findUnique.mockResolvedValue(null);
    expect(await currentSession()).toBeNull();
  });
  it("accepts an unexpired session only for the configured account and credentials", async () => {
    const session = valid();
    mocks.sessions.findUnique.mockResolvedValue(session);
    expect(await currentSession()).toEqual({ ...session, role: "owner" });
    mocks.sessions.findUnique.mockResolvedValue({ ...valid(), expiresAt: new Date(0) });
    expect(await currentSession()).toBeNull();
    mocks.sessions.findUnique.mockResolvedValue({ ...valid(), userId: "other" });
    expect(await currentSession()).toBeNull();
    mocks.sessions.findUnique.mockResolvedValue({ ...valid(), credentialVersion: "old-password" });
    expect(await currentSession()).toBeNull();
  });
  it("opens a visit only while its invite is neither revoked nor expired", async () => {
    const visit = (invite: { revokedAt: Date | null; expiresAt: Date | null } | null) => ({ ...valid(), inviteId: "invite", invite });
    mocks.sessions.findUnique.mockResolvedValue(visit({ revokedAt: null, expiresAt: null }));
    expect(await currentSession()).toMatchObject({ role: "visitor", userId: "owner" });
    mocks.sessions.findUnique.mockResolvedValue(visit({ revokedAt: new Date(), expiresAt: null }));
    expect(await currentSession()).toBeNull();
    mocks.sessions.findUnique.mockResolvedValue(visit({ revokedAt: null, expiresAt: new Date(Date.now() - 1) }));
    expect(await currentSession()).toBeNull();
    mocks.sessions.findUnique.mockResolvedValue(visit(null));
    expect(await currentSession()).toBeNull();
    // a visita também cai quando a senha do dono muda
    mocks.sessions.findUnique.mockResolvedValue({ ...visit({ revokedAt: null, expiresAt: null }), credentialVersion: "old-password" });
    expect(await currentSession()).toBeNull();
  });
  it("opens a friend only on the account the invite created, on an invite of the owner", async () => {
    const friend = (over: Record<string, unknown> = {}, invite: Record<string, unknown> = {}) => ({ ...valid(), userId: "guest", inviteId: "invite",
      invite: { revokedAt: null, expiresAt: null, userId: "owner", guestUserId: "guest", ...invite }, ...over });
    mocks.sessions.findUnique.mockResolvedValue(friend());
    expect(await currentSession()).toMatchObject({ role: "friend", userId: "guest" });
    // a sessão de amigo nunca anda na conta do dono, nem em outra conta, nem num convite de outro dono
    mocks.sessions.findUnique.mockResolvedValue(friend({ userId: "owner" }));
    expect(await currentSession()).toBeNull();
    mocks.sessions.findUnique.mockResolvedValue(friend({ userId: "other" }));
    expect(await currentSession()).toBeNull();
    mocks.sessions.findUnique.mockResolvedValue(friend({}, { userId: "someone-else" }));
    expect(await currentSession()).toBeNull();
    mocks.sessions.findUnique.mockResolvedValue(friend({}, { revokedAt: new Date() }));
    expect(await currentSession()).toBeNull();
    mocks.sessions.findUnique.mockResolvedValue({ ...friend(), credentialVersion: "old-password" });
    expect(await currentSession()).toBeNull();
    // e uma sessão de visita na conta de um convidado não vira nada
    mocks.sessions.findUnique.mockResolvedValue({ ...valid(), userId: "guest", inviteId: "invite", invite: { revokedAt: null, expiresAt: null, userId: "owner", guestUserId: null } });
    expect(await currentSession()).toBeNull();
  });
  it("gives a friend a week, never past the invite", async () => {
    await createSession("guest", { id: "invite", expiresAt: null, guestUserId: "guest" });
    const data = mocks.sessions.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ userId: "guest", inviteId: "invite" });
    expect(data.expiresAt.getTime()).toBeGreaterThan(Date.now() + 6 * 24 * 60 * 60 * 1000);
  });
  it("binds a visit to its invite and never lets it outlive the invite", async () => {
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
    await createSession("owner", { id: "invite", expiresAt });
    const data = mocks.sessions.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ userId: "owner", inviteId: "invite" });
    expect(data.expiresAt.getTime()).toBe(expiresAt.getTime());
    expect(mocks.jar.set.mock.calls[0][2].maxAge).toBeLessThanOrEqual(3600);
    await createSession("owner", { id: "invite", expiresAt: null });
    const open = mocks.sessions.create.mock.calls[1][0].data;
    expect(open.expiresAt.getTime()).toBeLessThanOrEqual(Date.now() + 24 * 60 * 60 * 1000);
  });
  it("stores only a digest and uses protected cookies", async () => {
    vi.stubEnv("NODE_ENV", "production");
    await createSession("owner");
    const [name, token, options] = mocks.jar.set.mock.calls[0];
    expect(name).toBe(SESSION_COOKIE);
    expect(options).toMatchObject({ httpOnly: true, secure: true, sameSite: "lax", path: "/" });
    expect(mocks.sessions.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tokenHash: tokenHash(token), userId: "owner" }) });
    expect(mocks.sessions.create.mock.calls[0][0].data.tokenHash).not.toBe(token);
  });
  it("revokes the session on logout", async () => {
    await deleteSession();
    expect(mocks.sessions.deleteMany).toHaveBeenCalledWith({ where: { tokenHash: tokenHash("a".repeat(64)) } });
    expect(mocks.jar.delete).toHaveBeenCalledWith(SESSION_COOKIE);
  });
});
