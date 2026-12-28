import { expect, it, vi } from "vitest";

const t0 = Date.parse("2026-12-26T20:00:00Z");
/** Um dia de escuta: três faixas soltas, a repetida quatro vezes e mais uma no fim. */
const tocadas = ["Uma", "Duas", "Três", "Refrão", "Refrão", "Refrão", "Refrão", "Última"].map((track, i) => ({
  rawArtistName: track === "Refrão" ? "Banda Sintética" : `Artista ${i}`, rawTrackName: track, playedAt: new Date(t0 + i * 240_000), albumId: null, trackId: null,
}));
vi.mock("@/lib/db/prisma", () => ({ prisma: {
  user: { findUnique: async () => ({ timezone: "UTC" }) },
  listeningEvent: { findFirst: async () => tocadas[0], findMany: async () => tocadas, groupBy: async () => [], count: async () => tocadas.length },
} }));
vi.mock("@/modules/ai-analysis/application/ai-analysis-service", () => ({ AIAnalysisService: class {} }));
vi.mock("@/modules/recommendations/infrastructure/itunes-preview-adapter", () => ({ ItunesPreviewAdapter: class { findPreview = async () => null; } }));
import { ConversationService } from "./conversation-service";

it("a prova da repetida leva a hora da última vez, pra visita só ver horas depois", async () => {
  const reading = { headline: "Refrão no repeat", narrative: "A Banda Sintética não saiu do lugar.", insight: "", form: "a", angle: "loop", referencedEvidence: ["loop"] };
  const ai = { peekPack: async (_: string, period: string) => (period === "7d" ? { stale: false, view: { source: "ai", builtAt: "2026-12-27T00:00:00Z", readings: [reading] } } : null) };
  const { view } = await new ConversationService(ai as never).load("owner");
  expect(view.moments).toHaveLength(1);
  expect(view.moments[0].evidence).toMatchObject({ kind: "loop", times: 4, lastAt: tocadas[6].playedAt.toISOString() });
});
