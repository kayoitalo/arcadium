import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { RecommendationService } from "@/modules/recommendations/application/recommendation-service";
import { ListenBrainzExperiment } from "@/modules/recommendations/infrastructure/listenbrainz-experiment";
import { recordingText } from "@/lib/music/recording-match";
export const maxDuration = 20;
const requestSchema = z.object({ recordingMbid: z.string().uuid(), baselineSessionId: z.string().min(1).max(100) });
export async function POST(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  if (process.env.ARCADIUM_LISTENBRAINZ_EXPERIMENT !== "true") return fail("Experimento desativado.", 404);
  const body = requestSchema.safeParse(await request.json().catch(() => null));
  if (!body.success) return fail("Informe uma gravação MusicBrainz e uma sessão de referência.", 400);
  try {
    const baseline = await new RecommendationService().getSession(body.data.baselineSessionId, access.userId);
    if (!baseline) return fail("Sessão não encontrada.", 404);
    const key = (artist: string, track: string) => JSON.stringify([recordingText(artist), recordingText(track)]);
    const keys = new Set(baseline.items.map((item) => key(item.artistName, item.trackName)));
    const candidates = await new ListenBrainzExperiment().candidates(body.data.recordingMbid);
    return json({ baselineSessionId: baseline.sessionId, baselineAlgorithm: baseline.algorithmVersion,
      candidates: candidates.map((item) => ({ ...item, textOverlapWithBaseline: keys.has(key(item.artistName, item.trackName)) })),
      comparison: { total: candidates.length, textOverlap: candidates.filter((item) => keys.has(key(item.artistName, item.trackName))).length,
        limitation: "Comparação textual com a sessão, não confirmação de gravação nem medida de qualidade. A fonte pode agrupar versões ao vivo, de estúdio e remasters em identificadores canônicos; identidade de versão não verificada." } },
      { });
  } catch { return json({ error: "Experimento indisponível temporariamente." }, { status: 503, headers: { "Cache-Control": "no-store" } }); }
}
