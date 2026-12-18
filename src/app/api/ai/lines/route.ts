import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { AIAnalysisService } from "@/modules/ai-analysis/application/ai-analysis-service";
import { logAi } from "@/modules/ai-analysis/application/ai-log";
import { SCREEN_KEYS } from "@/modules/ai-analysis/domain/ai-analysis.types";

export const dynamic = "force-dynamic";

const query = z.object({
  screen: z.enum(SCREEN_KEYS).optional(),
  period: z.enum(["7d", "30d", "1y", "all"]).optional(),
});

/**
 * As frases de uma tela, lidas dos pacotes prontos. Nunca gera nada: quem
 * gera é a conversa (na primeira visita) e o cron.
 */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const params = new URL(request.url).searchParams;
  const parsed = query.safeParse({ screen: params.get("screen") ?? undefined, period: params.get("period") ?? undefined });
  if (!parsed.success) return fail("Tela ou período inválido.", 400);
  const { screen, period } = parsed.data;
  try {
    return json(await new AIAnalysisService().getScreenLines(access.userId, screen, period));
  } catch (error) {
    logAi("ai.route_failed", { route: "lines", screen, period, message: String(error).slice(0, 200) }, "error");
    return fail("Não foi possível ler as frases.", 500);
  }
}
