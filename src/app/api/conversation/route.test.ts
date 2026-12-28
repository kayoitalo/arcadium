import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ authorize: vi.fn(), after: vi.fn(), load: vi.fn(), present: vi.fn(), allowed: vi.fn(), user: vi.fn() }));
vi.mock("next/server", async (original) => ({ ...await original<typeof import("next/server")>(), after: mocks.after }));
vi.mock("@/lib/security/api-auth", () => ({ authorizeApi: mocks.authorize }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { user: { findUnique: mocks.user } } }));
vi.mock("@/lib/runtime/deployment-policy.mjs", () => ({ automaticAiAllowed: mocks.allowed }));
vi.mock("@/modules/conversation/application/conversation-service", () => ({ ConversationService: class { load = mocks.load; } }));
vi.mock("@/modules/conversation/application/editorial-service", () => ({ EditorialService: class { present = mocks.present; } }));
vi.mock("@/modules/ai-analysis/application/ai-analysis-service", () => ({ AIAnalysisService: class { refreshPack = vi.fn(); } }));
import { GET } from "./route";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.user.mockResolvedValue({ id: "owner" });
  mocks.load.mockResolvedValue({ view: { moments: [], writing: true }, refresh: "30d" });
  mocks.present.mockImplementation(async (_user, view) => view);
  mocks.allowed.mockReturnValue(true);
});

describe("a conversa", () => {
  it("pede leitura nova pro dono quando falta", async () => {
    mocks.authorize.mockResolvedValue({ userId: "owner", visitor: false });
    const response = await GET(new Request("https://app.test/api/conversation"));
    expect(mocks.after).toHaveBeenCalledTimes(1);
    expect((await response.json()).writing).toBe(true);
  });
  it("na visita só lê o que está escrito: nunca gasta a cota de IA do dono", async () => {
    mocks.authorize.mockResolvedValue({ userId: "owner", visitor: true });
    const response = await GET(new Request("https://app.test/api/conversation"));
    expect(mocks.after).not.toHaveBeenCalled();
    expect((await response.json()).writing).toBe(false);
  });
  it("na visita, o último dia fica de fora e nenhum assunto é registrado", async () => {
    mocks.load.mockResolvedValue({ view: { moments: [{ period: "1d", evidence: {} }, { period: "7d", evidence: {} }, { period: "7d", evidence: { lastAt: new Date().toISOString() } }], writing: false }, refresh: null });
    mocks.authorize.mockResolvedValue({ userId: "owner", visitor: true });
    await GET(new Request("https://app.test/api/conversation"));
    expect(mocks.present).toHaveBeenLastCalledWith("owner", expect.objectContaining({ moments: [{ period: "7d", evidence: {} }] }), false, false);
    mocks.authorize.mockResolvedValue({ userId: "owner", visitor: false });
    await GET(new Request("https://app.test/api/conversation"));
    expect(mocks.present.mock.lastCall![1].moments).toHaveLength(3);
    expect(mocks.present.mock.lastCall![3]).toBe(true);
  });
});
