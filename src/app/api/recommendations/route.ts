import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { RecommendationService } from "@/modules/recommendations/application/recommendation-service";
import { sessionRequest } from "@/modules/recommendations/domain/contracts";
import { discoveryError } from "@/modules/recommendations/infrastructure/api-error";
export const dynamic = "force-dynamic";
export const maxDuration = 60;
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  try {
    if (new URL(request.url).searchParams.get("history") === "1") {
      const sessions = await new RecommendationService().getRecentSessions(access.userId);
      return json({ sessions });
    }
    const session = await new RecommendationService().getLatestSession(access.userId);
    return json(session || { items: [] });
  } catch (error) { return discoveryError(error); }
}
export async function POST(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const body = sessionRequest.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("Pedido de descoberta inválido.", 400);
  const { proximity, fame, ...input } = body.data;
  try {
    const session = await new RecommendationService().generateSession({
      ...input, userId: access.userId, size: input.intent === "TERRITORY" ? 6 : 8,
      dials: proximity !== undefined && fame !== undefined ? { proximity, fame } : undefined,
    });
    return json(session);
  } catch (error) { return discoveryError(error); }
}
