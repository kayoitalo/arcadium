import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  SemEdicao: class extends Error {},
  auth: vi.fn(), cadernos: vi.fn(), escolher: vi.fn(), catalogo: vi.fn(() => "catalogo-do-amigo"), spotify: vi.fn(() => "spotify-do-amigo"),
  construido: vi.fn(), view: vi.fn(async () => ({ today: {} })), marcar: vi.fn(async () => true), devolver: vi.fn(async () => true),
}));
vi.mock("@/lib/security/api-auth", () => ({ authorizeApi: mocks.auth }));
vi.mock("@/modules/classics/application/amigos", () => ({ cadernosDe: mocks.cadernos, escolherCadernos: mocks.escolher, catalogoDoAmigo: mocks.catalogo, spotifyDoAmigo: mocks.spotify }));
vi.mock("@/modules/classics/application/classics-service", () => ({
  isDayKey: () => true, isMonthKey: () => true,
  SemEdicao: mocks.SemEdicao,
  ClassicsService: class { constructor(...args: unknown[]) { mocks.construido(...args); } view = mocks.view; marcar = mocks.marcar; devolver = mocks.devolver; },
}));
import { GET, POST } from "./route";

const friend = { userId: "guest", visitor: false, role: "friend", inviteId: "invite" };
const owner = { userId: "owner", visitor: false, role: "owner", inviteId: null };
const post = (body: unknown) => new Request("https://app.test/api/classics", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

beforeEach(() => { vi.clearAllMocks(); mocks.cadernos.mockResolvedValue(["rock"]); });

describe("o Clássico do amigo na rota", () => {
  it("a folha do amigo sai no modo amigo, com o catálogo de teto do convite dele", async () => {
    mocks.auth.mockResolvedValue(friend);
    expect((await GET(new Request("https://app.test/api/classics"))).status).toBe(200);
    expect(mocks.catalogo).toHaveBeenCalledWith("invite");
    expect(mocks.construido).toHaveBeenCalledWith("catalogo-do-amigo", "spotify-do-amigo", false, true);
    expect(mocks.spotify).toHaveBeenCalledWith("invite");
    expect(mocks.view).toHaveBeenCalledWith("guest");
  });
  it("antes do guia, não sai jornal: o primeiro disco depende dos cadernos", async () => {
    mocks.auth.mockResolvedValue(friend);
    mocks.cadernos.mockResolvedValue([]);
    const response = await GET(new Request("https://app.test/api/classics"));
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ guia: true });
    expect(mocks.view).not.toHaveBeenCalled();
    // o guia abre
    const guia = await (await GET(new Request("https://app.test/api/classics?guia"))).json();
    expect(guia.guia).toHaveLength(10);
  });
  it("o ouvi marca na conta do amigo e devolve a folha", async () => {
    mocks.auth.mockResolvedValue(friend);
    expect((await POST(post({ action: "OUVI", faixas: [0, 1], marcada: true }))).status).toBe(200);
    expect(mocks.marcar).toHaveBeenCalledWith("guest", [0, 1], true, expect.any(Date), undefined);
  });
  it("o ouvi num disco que já passou leva qual disco é", async () => {
    mocks.auth.mockResolvedValue(friend);
    expect((await POST(post({ action: "OUVI", albumKey: "thriller", faixas: [2], marcada: true }))).status).toBe(200);
    expect(mocks.marcar).toHaveBeenCalledWith("guest", [2], true, expect.any(Date), "thriller");
  });
  it("devolver serve pro dono e pro amigo, cada um na sua conta", async () => {
    for (const quem of [owner, friend]) {
      mocks.auth.mockResolvedValue(quem);
      expect((await POST(post({ action: "DEVOLVER", albumKey: "thriller", devolvido: true }))).status).toBe(200);
      expect(mocks.devolver).toHaveBeenLastCalledWith(quem.userId, "thriller", true);
    }
  });
  it("a visita antes da primeira edição lê que não tem jornal, em vez de abrir um", async () => {
    mocks.auth.mockResolvedValue({ ...owner, visitor: true, role: "visitor", inviteId: "invite" });
    mocks.view.mockRejectedValueOnce(new mocks.SemEdicao());
    expect((await GET(new Request("https://app.test/api/classics"))).status).toBe(404);
  });
  it("guarda os cadernos do guia", async () => {
    mocks.auth.mockResolvedValue(friend);
    mocks.escolher.mockResolvedValue(["rock", "jazz"]);
    expect(await (await POST(post({ action: "CADERNOS", cadernos: ["jazz", "rock"] }))).json()).toEqual({ cadernos: ["rock", "jazz"] });
    expect(mocks.escolher).toHaveBeenCalledWith("guest", ["jazz", "rock"]);
  });
  it("o ouvi e o guia são só do amigo: o dono tem o histórico", async () => {
    mocks.auth.mockResolvedValue(owner);
    expect((await POST(post({ action: "OUVI", faixas: [0], marcada: true }))).status).toBe(403);
    expect((await POST(post({ action: "CADERNOS", cadernos: ["rock"] }))).status).toBe(403);
    expect(mocks.marcar).not.toHaveBeenCalled();
    expect(mocks.escolher).not.toHaveBeenCalled();
  });
});
