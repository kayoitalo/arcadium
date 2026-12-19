import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ configured: vi.fn(), create: vi.fn(), current: vi.fn(), limit: vi.fn(), sweep: vi.fn(), invite: vi.fn(), used: vi.fn() }));
vi.mock("@/lib/security/session", () => ({ authConfigured: mocks.configured, createSession: mocks.create, currentSession: mocks.current }));
vi.mock("@/lib/security/rate-limit", () => ({ consumeLimit: mocks.limit, sweepLimits: mocks.sweep }));
vi.mock("@/lib/security/visitor-invite", () => ({ usableInvite: mocks.invite, markInviteUsed: mocks.used }));
import { POST } from "./route";

const token = "A".repeat(43);
const request = (body: unknown = { token }, origin = "https://app.test") => new Request("https://app.test/api/auth/visit", {
  method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
});
const invite = { id: "invite", userId: "owner", expiresAt: null };
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("APP_ORIGIN", "https://app.test");
  mocks.configured.mockReturnValue(true);
  mocks.limit.mockResolvedValue(true);
  mocks.invite.mockResolvedValue(invite);
  mocks.current.mockResolvedValue(null);
});
afterEach(() => vi.unstubAllEnvs());

describe("entrada da visita", () => {
  it("abre uma sessão de visita presa ao convite e conta o uso", async () => {
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(mocks.invite).toHaveBeenCalledWith(token);
    expect(mocks.create).toHaveBeenCalledWith("owner", { id: "invite", expiresAt: null });
    expect(mocks.used).toHaveBeenCalledWith("invite");
  });
  it("não abre nada com convite fechado, origem de fora ou corpo estranho", async () => {
    mocks.invite.mockResolvedValue(null);
    expect((await POST(request())).status).toBe(404);
    expect((await POST(request({ token }, "https://attacker.test"))).status).toBe(403);
    expect((await POST(request({ token, extra: 1 }))).status).toBe(400);
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("segura enxurrada: no total e por convite", async () => {
    mocks.limit.mockResolvedValueOnce(false);
    expect((await POST(request())).status).toBe(429);
    expect(mocks.invite).not.toHaveBeenCalled();
    mocks.limit.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await POST(request())).status).toBe(429);
    expect(mocks.limit).toHaveBeenLastCalledWith("visit-entry:invite", expect.any(Number), expect.any(Number));
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("o convite de amigo abre a sessão na conta dele, nunca na do dono", async () => {
    mocks.invite.mockResolvedValue({ id: "invite", userId: "owner", guestUserId: "guest", expiresAt: null });
    const response = await POST(request());
    expect(await response.json()).toEqual({ success: true, amigo: true });
    expect(mocks.create).toHaveBeenCalledWith("guest", { id: "invite", expiresAt: null, guestUserId: "guest" });
  });
  it("o dono abrindo o próprio link continua dono", async () => {
    mocks.current.mockResolvedValue({ role: "owner" });
    expect(await (await POST(request())).json()).toEqual({ owner: true });
    expect(mocks.create).not.toHaveBeenCalled();
  });
  it("sem acesso configurado, nada abre", async () => {
    mocks.configured.mockReturnValue(false);
    expect((await POST(request())).status).toBe(503);
    expect(mocks.invite).not.toHaveBeenCalled();
  });
});
