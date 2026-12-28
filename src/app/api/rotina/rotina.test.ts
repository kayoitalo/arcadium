import { beforeEach, describe, expect, it, vi } from "vitest";
import vercel from "../../../../vercel.json";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), sync: vi.fn(), ai: vi.fn(), aiAllowed: vi.fn(), dias: vi.fn(), artistas: vi.fn(), capas: vi.fn(), catalogo: vi.fn() }));
vi.mock("@/lib/security/api-auth", () => ({ authorizeApi: mocks.auth }));
vi.mock("@/lib/runtime/deployment-policy.mjs", () => ({ manualAiAllowed: mocks.aiAllowed }));
vi.mock("@/modules/listening/application/history-source", () => ({ syncHistory: mocks.sync }));
vi.mock("@/modules/ai-analysis/application/ai-analysis-service", () => ({ AIAnalysisService: class { refreshStalest = mocks.ai; } }));
vi.mock("@/modules/classics/application/classics-service", () => ({ ClassicsService: class { completarDias = mocks.dias; } }));
vi.mock("@/modules/enrichment/application/enrichment-service", () => ({ EnrichmentService: class { enrichUnresolvedArtists = mocks.artistas; enrichMissingAlbumCovers = mocks.capas; enrichAlbumsFromCatalog = mocks.catalogo; } }));
import { POST as acervo } from "./acervo/route";
import { POST as escuta } from "./escuta/route";

const pedido = () => new Request("https://app.test/api/rotina/x", { method: "POST" });
beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  mocks.auth.mockResolvedValue({ userId: "owner" });
  mocks.aiAllowed.mockReturnValue(true);
  mocks.sync.mockResolvedValue({ user: { username: "segredo" }, sync: { inserted: 4 } });
  mocks.ai.mockResolvedValue([]);
  mocks.dias.mockResolvedValue({ completados: 0 });
  mocks.artistas.mockResolvedValue({ resolved: 1, details: [{ name: "Artista" }] });
  mocks.capas.mockResolvedValue({ resolved: 1 });
  mocks.catalogo.mockResolvedValue({ matched: 1 });
});

describe("o agendador", () => {
  it("aponta pras duas rotas que existem, uma vez por hora cada: o plano grátis dá 5.000 rodadas por mês", async () => {
    expect(Object.values(vercel.schedules).map((s) => s.path).sort()).toEqual(["/api/rotina/acervo", "/api/rotina/escuta"]);
    for (const { schedule } of Object.values(vercel.schedules)) expect(schedule).toMatch(/^\d{1,2} \* \* \* \*$/);
  });
  it("as duas aceitam a senha do agendador", async () => {
    await escuta(pedido()); await acervo(pedido());
    for (const [, cron] of mocks.auth.mock.calls) expect(cron).toBe(true);
  });
});
describe("a rotina da escuta", () => {
  it("busca, depois renova os textos, e não diz o nome de usuário", async () => {
    const response = await escuta(pedido()), texto = await response.text();
    expect(response.status).toBe(200);
    expect(JSON.parse(texto)).toEqual({ novas: 4, textos: [] });
    expect(texto).not.toContain("segredo");
    expect(mocks.sync.mock.invocationCallOrder[0]).toBeLessThan(mocks.ai.mock.invocationCallOrder[0]);
  });
  it("sem o histórico, sai como erro e não gasta a cota da IA", async () => {
    mocks.sync.mockRejectedValue(new Error("fora"));
    expect((await escuta(pedido())).status).toBe(500);
    expect(mocks.ai).not.toHaveBeenCalled();
  });
});
describe("a rotina do acervo", () => {
  it("um lote que quebra não leva os outros, mas a rodada aparece como erro", async () => {
    mocks.artistas.mockRejectedValue(new Error("MusicBrainz"));
    const response = await acervo(pedido());
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: "Quebrou: artistas.", feito: { capas: { resolved: 1 }, catalogo: { matched: 1 } } });
  });
  it("tudo certo: 200, com os números e sem os nomes", async () => {
    const response = await acervo(pedido());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ feito: { classico: { completados: 0 }, artistas: { resolved: 1 }, capas: { resolved: 1 }, catalogo: { matched: 1 } } });
  });
});
