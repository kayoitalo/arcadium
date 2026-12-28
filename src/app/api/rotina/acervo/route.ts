import { authorizeApi } from "@/lib/security/api-auth";
import { fail, json } from "@/lib/http/api";
import { ClassicsService } from "@/modules/classics/application/classics-service";
import { EnrichmentService } from "@/modules/enrichment/application/enrichment-service";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Depois disso nenhum lote começa um item novo: sobra tempo pro último terminar antes do corte da Vercel. */
const TRABALHO_MS = 220_000;

/**
 * De hora em hora, meia hora depois da escuta: artistas, capas, catálogo e os
 * dias do Clássico que saíram sem faixas, em lotes pequenos. Um lote que quebra
 * não leva os outros; a resposta diz qual foi, e com algum quebrado sai como erro.
 */
export async function POST(request: Request) {
  const access = await authorizeApi(request, true);
  if (access.response) return access.response;
  const { userId } = access, ate = Date.now() + TRABALHO_MS, service = new EnrichmentService();
  const lotes: Array<[string, () => Promise<unknown>]> = [
    ["classico", () => new ClassicsService().completarDias()],
    ["artistas", async () => { const { details: _details, ...resumo } = await service.enrichUnresolvedArtists(userId, 5, ate); return resumo; }],
    ["capas", () => service.enrichMissingAlbumCovers(userId, 10, ate)],
    ["catalogo", () => service.enrichAlbumsFromCatalog(userId, 8, ate)],
  ];
  const feito: Record<string, unknown> = {}, quebrados: string[] = [];
  for (const [nome, lote] of lotes) {
    if (Date.now() >= ate) { feito[nome] = "sem tempo"; continue; }
    try { feito[nome] = await lote(); } catch (error) {
      console.error(`[rotina] o lote ${nome} quebrou:`, error);
      quebrados.push(nome);
    }
  }
  return quebrados.length ? fail(`Quebrou: ${quebrados.join(", ")}.`, 500, { feito }) : json({ feito });
}
