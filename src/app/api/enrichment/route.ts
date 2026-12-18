import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, serverError } from "@/lib/http/api";
import { EnrichmentService } from "@/modules/enrichment/application/enrichment-service";

const enrichmentService = new EnrichmentService();

/**
 * O lote do catálogo da Apple anda no ritmo da API deles (~19 chamadas
 * por minuto) e leva perto de 40s; o padrão da Vercel cortaria antes.
 */
export const maxDuration = 60;

/** Corpo opcional: sem ele (ou com lixo), vale o lote padrão de artistas. */
const batchRequest = z.object({
  action: z.enum(["all", "covers", "catalog"]).catch("all"),
  batchSize: z.number().catch(5).transform((size) => (size ? Math.min(20, Math.max(1, size)) : 5)),
}).catch({ action: "all", batchSize: 5 });

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  try {
    return json({ success: true, data: await enrichmentService.getCoverageStats(access.userId) });
  } catch (error) {
    return serverError("enrichment", error, "Não consegui medir a cobertura agora.");
  }
}

/** Aceita o agendador: o job de hora em hora avança artistas, capas e catálogo em lotes pequenos. */
export async function POST(request: Request) {
  const access = await authorizeApi(request, true);
  if (access.response) return access.response;
  const userId = access.userId;
  const { action, batchSize } = batchRequest.parse(await request.json().catch(() => null));
  try {
    if (action === "covers") {
      const covers = await enrichmentService.enrichMissingAlbumCovers(userId, batchSize);
      return json({ success: true, data: { covers, coverage: await enrichmentService.getCoverageStats(userId) } });
    }
    if (action === "catalog") {
      // duas chamadas por disco: mais de 8 não cabe em um minuto
      const catalog = await enrichmentService.enrichAlbumsFromCatalog(userId, Math.min(8, batchSize));
      return json({ success: true, data: { catalog, coverage: await enrichmentService.getCoverageStats(userId) } });
    }
    const summary = await enrichmentService.enrichUnresolvedArtists(userId, batchSize);
    return json({ success: true, data: { summary, coverage: await enrichmentService.getCoverageStats(userId) } });
  } catch (error) {
    return serverError("enrichment", error, "O enriquecimento falhou nesta rodada.");
  }
}
