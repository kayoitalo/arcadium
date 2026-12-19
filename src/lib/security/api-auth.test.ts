import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ session: vi.fn(), findUser: vi.fn(), limit: vi.fn() }));
vi.mock("./session", () => ({ currentSession: mocks.session }));
vi.mock("./rate-limit", () => ({ consumeLimit: mocks.limit }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { user: { findUnique: mocks.findUser } } }));
import { authorizeApi } from "./api-auth";

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("CRON_SECRET", "cron-secret");
  vi.stubEnv("AUTH_USER_ID", "owner");
  vi.stubEnv("APP_ORIGIN", "https://app.test");
});
afterEach(() => vi.unstubAllEnvs());

describe("API access", () => {
  it("rejects scheduler credentials on previews before looking up the owner", async () => {
    vi.stubEnv("VERCEL_ENV", "preview");
    const request = new Request("https://app.test/api/sync", { method: "POST", headers: { authorization: "Bearer cron-secret" } });
    expect((await authorizeApi(request, true)).response?.status).toBe(403);
    expect(mocks.findUser).not.toHaveBeenCalled();
  });
  it("denies anonymous reads and mutations before accessing user data", async () => {
    mocks.session.mockResolvedValue(null);
    for (const method of ["GET", "POST", "DELETE"]) {
      const result = await authorizeApi(new Request("https://app.test/api/user/data", { method }));
      expect(result.response?.status).toBe(401);
    }
    expect(mocks.findUser).not.toHaveBeenCalled();
  });
  it("binds browser calls to the session and rejects cross-site writes", async () => {
    mocks.session.mockResolvedValue({ userId: "session-owner" });
    expect(await authorizeApi(new Request("https://app.test/api/history"))).toEqual({ userId: "session-owner", visitor: false, role: "owner", inviteId: null });
    expect(await authorizeApi(new Request("https://app.test/api/sync", { method: "POST", headers: { origin: "https://app.test" } }))).toEqual({ userId: "session-owner", visitor: false, role: "owner", inviteId: null });
    expect(mocks.limit).not.toHaveBeenCalled();
    const rejected = await authorizeApi(new Request("https://app.test/api/user/data", { method: "DELETE", headers: { origin: "https://attacker.test" } }));
    expect(rejected.response?.status).toBe(403);
  });
  it("allows scheduler credentials only on explicitly opted-in POST routes", async () => {
    mocks.session.mockResolvedValue(null);
    mocks.findUser.mockResolvedValue({ id: "owner" });
    const post = new Request("https://app.test/api/sync", { method: "POST", headers: { authorization: "Bearer cron-secret" } });
    expect(await authorizeApi(post, true)).toEqual({ userId: "owner", visitor: false, role: "owner", inviteId: null });
    expect(mocks.findUser).toHaveBeenCalledWith({ where: { id: "owner" }, select: { id: true } });
    expect((await authorizeApi(post)).response?.status).toBe(401);
    expect((await authorizeApi(new Request(post.url, { headers: post.headers }), true)).response?.status).toBe(401);
  });
  it("lets a visitor read the owner's showcase, counted against the visit's limit", async () => {
    mocks.session.mockResolvedValue({ userId: "owner", role: "visitor", tokenHash: "f".repeat(64), inviteId: "invite" });
    mocks.limit.mockResolvedValue(true);
    expect(await authorizeApi(new Request("https://app.test/api/classics"))).toEqual({ userId: "owner", visitor: true, role: "visitor", inviteId: "invite" });
    expect(mocks.limit).toHaveBeenCalledWith(`visit:${"f".repeat(32)}`, expect.any(Number), expect.any(Number));
  });
  it("refuses a visitor anything that writes, costs or exposes, before touching the limit", async () => {
    mocks.session.mockResolvedValue({ userId: "owner", role: "visitor", tokenHash: "f".repeat(64), inviteId: "invite" });
    mocks.limit.mockResolvedValue(true);
    const origin = { origin: "https://app.test" };
    for (const [method, path] of [["GET", "/api/user/data"], ["GET", "/api/now-playing"], ["GET", "/api/visitor-invites"], ["GET", "/api/classics/spotify"],
      ["POST", "/api/classics"], ["POST", "/api/ai/refresh"], ["POST", "/api/sync"], ["DELETE", "/api/user/data"], ["POST", "/api/visitor-invites"]]) {
      const result = await authorizeApi(new Request(`https://app.test${path}`, { method, headers: origin }));
      expect(result.response?.status, `${method} ${path}`).toBe(403);
    }
    expect(mocks.limit).not.toHaveBeenCalled();
  });
  it("gives a visitor's photo lookups their own smaller ceiling and answers 429 past it", async () => {
    mocks.session.mockResolvedValue({ userId: "owner", role: "visitor", tokenHash: "f".repeat(64), inviteId: "invite" });
    mocks.limit.mockResolvedValue(true);
    const lookup = () => new Request("https://app.test/api/artist-portrait", { method: "POST", headers: { origin: "https://app.test" } });
    expect(await authorizeApi(lookup())).toEqual({ userId: "owner", visitor: true, role: "visitor", inviteId: "invite" });
    expect(mocks.limit).toHaveBeenCalledWith(`visit-lookup:${"f".repeat(32)}`, expect.any(Number), expect.any(Number));
    mocks.limit.mockResolvedValueOnce(false);
    expect((await authorizeApi(lookup())).response?.status).toBe(429);
    mocks.limit.mockResolvedValue(false);
    expect((await authorizeApi(new Request("https://app.test/api/year"))).response?.status).toBe(429);
  });
  it("opens only the friend's own Classic, on the friend's account, counted per invite", async () => {
    mocks.session.mockResolvedValue({ userId: "guest", role: "friend", tokenHash: "e".repeat(64), inviteId: "invite" });
    mocks.limit.mockResolvedValue(true);
    expect(await authorizeApi(new Request("https://app.test/api/classics"))).toEqual({ userId: "guest", visitor: false, role: "friend", inviteId: "invite" });
    expect(mocks.limit).toHaveBeenCalledWith("friend:invite", expect.any(Number), expect.any(Number));
    const write = await authorizeApi(new Request("https://app.test/api/classics", { method: "POST", headers: { origin: "https://app.test" } }));
    expect(write).toMatchObject({ userId: "guest", role: "friend" });
    expect(mocks.limit).toHaveBeenCalledWith("friend-write:invite", expect.any(Number), expect.any(Number));
  });
  it("refuses a friend the owner's listening, the Spotify of the Classic and every other write, before touching the limit", async () => {
    mocks.session.mockResolvedValue({ userId: "guest", role: "friend", tokenHash: "e".repeat(64), inviteId: "invite" });
    mocks.limit.mockResolvedValue(true);
    const origin = { origin: "https://app.test" };
    for (const [method, path] of [["GET", "/api/history"], ["GET", "/api/conversation"], ["GET", "/api/now-playing"], ["GET", "/api/portrait"], ["GET", "/api/classics/spotify"],
      ["POST", "/api/classics/spotify"], ["POST", "/api/artist-portrait"], ["GET", "/api/visitor-invites"], ["POST", "/api/visitor-invites"], ["POST", "/api/ai/refresh"], ["DELETE", "/api/user/data"]]) {
      const result = await authorizeApi(new Request(`https://app.test${path}`, { method, headers: origin }));
      expect(result.response?.status, `${method} ${path}`).toBe(403);
    }
    expect(mocks.limit).not.toHaveBeenCalled();
  });
  it("answers 429 when a friend writes too much, even with reads to spare", async () => {
    mocks.session.mockResolvedValue({ userId: "guest", role: "friend", tokenHash: "e".repeat(64), inviteId: "invite" });
    mocks.limit.mockResolvedValueOnce(false);
    expect((await authorizeApi(new Request("https://app.test/api/classics", { method: "POST", headers: { origin: "https://app.test" } }))).response?.status).toBe(429);
  });
  it("fails closed on database or session errors", async () => {
    mocks.session.mockRejectedValue(new Error("database unavailable"));
    expect((await authorizeApi(new Request("https://app.test/api/history"))).response?.status).toBe(503);
  });
});
