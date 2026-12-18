import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { privateDownloadFailure } from "@/lib/http/private-download";
import { DiscoveryMemoryService } from "@/modules/recommendations/application/discovery-memory-service";
import { memoryQuery } from "@/modules/recommendations/domain/discovery-memory";
import { discoveryError } from "@/modules/recommendations/infrastructure/api-error";

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return privateDownloadFailure(request, access.response);
  const params = new URL(request.url).searchParams;
  try {
    const service = new DiscoveryMemoryService();
    if (params.get("summary") === "1") return json(await service.summary(access.userId));
    const query = memoryQuery.safeParse(Object.fromEntries(["q", "responses", "cursor"].flatMap((key) => params.has(key) ? [[key, params.get(key)]] : [])));
    if (!query.success) return fail("Filtro de memória inválido.", 400);
    const page = await service.list(access.userId, query.data);
    if (params.get("download") === "1") {
      return json({ exportedAt: new Date().toISOString(), scope: "filtered-page", filters: query.data, ...page },
        { headers: { "Content-Disposition": 'attachment; filename="arcadium-memoria-recorte.json"' } });
    }
    return json(page);
  } catch (error) {
    return discoveryError(error);
  }
}
