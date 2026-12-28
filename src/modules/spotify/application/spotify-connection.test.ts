import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ find: vi.fn(), update: vi.fn(), decrypt: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { providerConnection: { findUnique: mocks.find, update: mocks.update, updateMany: mocks.update } } }));
vi.mock("@/lib/security/token-crypto", () => ({ decryptJson: mocks.decrypt, encryptJson: vi.fn(), hasEncryptionKey: vi.fn() }));
beforeEach(() => {
  vi.resetModules(); vi.resetAllMocks(); vi.stubGlobal("fetch", vi.fn());
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  mocks.find.mockResolvedValue({ status: "ACTIVE", encryptedTokens: "synthetic-encrypted" });
  mocks.decrypt.mockReturnValue({ accessToken: "old", refreshToken: "fixture-refresh", expiresAt: 0, spotifyUserId: "fixture-user", displayName: "Fixture" });
  mocks.update.mockResolvedValue({});
});
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });
describe("Spotify shared cooldown and existing OAuth", () => {
  it.each([429, 503])("keeps valid authorization active during a temporary HTTP %i", async status => {
    vi.mocked(fetch).mockResolvedValue(new Response("", { status }));
    const { getValidAccessToken } = await import("./spotify-connection");
    expect(await getValidAccessToken("owner")).toBeNull(); expect(mocks.update).not.toHaveBeenCalled();
    expect(mocks.find).toHaveBeenCalledWith({ where: { userId_provider: { userId: "owner", provider: "spotify" } } });
  });
  it("still requests reauthorization for a refused refresh grant", async () => {
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
    const { getValidAccessToken } = await import("./spotify-connection");
    expect(await getValidAccessToken("owner")).toBeNull();
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "NEEDS_REAUTH" } }));
  });
  it.each([
    ["rede fora", () => Promise.reject(new TypeError("fetch failed"))],
    ["demora", () => Promise.reject(new DOMException("timeout", "TimeoutError"))],
    ["página de erro no lugar do JSON", () => Promise.resolve(new Response("<html>", { status: 200 }))],
    ["credencial do app errada", () => Promise.resolve(new Response(JSON.stringify({ error: "invalid_client" }), { status: 400 }))],
  ])("keeps the connection when the renewal fails for another reason: %s", async (_, answer) => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.mocked(fetch).mockImplementation(answer);
    const { getValidAccessToken } = await import("./spotify-connection");
    expect(await getValidAccessToken("owner")).toBeNull();
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("uses the token another call just renewed instead of asking to reconnect", async () => {
    const base = { spotifyUserId: "fixture-user", displayName: "Fixture" };
    mocks.decrypt.mockReturnValueOnce({ ...base, accessToken: "old", refreshToken: "first", expiresAt: 0 })
      .mockReturnValueOnce({ ...base, accessToken: "fresh", refreshToken: "second", expiresAt: Date.now() + 3_600_000 });
    vi.mocked(fetch).mockResolvedValue(new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
    const { getValidAccessToken } = await import("./spotify-connection");
    expect(await getValidAccessToken("owner")).toMatchObject({ accessToken: "fresh" });
    expect(mocks.update).not.toHaveBeenCalled();
  });
  it("tries to renew after a 401 before asking to reconnect", async () => {
    mocks.decrypt.mockReturnValue({ accessToken: "old", refreshToken: "r", expiresAt: Date.now() + 3_600_000, spotifyUserId: "u", displayName: "F" });
    vi.mocked(fetch).mockImplementation(async () => new Response(JSON.stringify({ access_token: "new", expires_in: 3600 }), { status: 200 }));
    const { recheckConnection } = await import("./spotify-connection");
    expect(await recheckConnection("owner", "old")).toBe(true);
    expect(mocks.update).not.toHaveBeenCalledWith(expect.objectContaining({ data: { status: "NEEDS_REAUTH" } }));
    vi.mocked(fetch).mockImplementation(async () => new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 }));
    expect(await recheckConnection("owner", "old")).toBe(false);
    expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ data: { status: "NEEDS_REAUTH" } }));
  });
});
