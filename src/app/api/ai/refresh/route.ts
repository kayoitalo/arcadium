import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { AIAnalysisService } from "@/modules/ai-analysis/application/ai-analysis-service";
import { logAi } from "@/modules/ai-analysis/application/ai-log";
import { manualAiAllowed } from "@/lib/runtime/deployment-policy.mjs";

export const dynamic = "force-dynamic";

/** Gera no máximo um pacote por chamada, mas uma resposta longa do modelo leva tempo. */
export const maxDuration = 180;

/**
 * Chamada pelo cron logo depois do sync de hora em hora: renova o pacote
 * de textos que mais precisar — um por execução, no ritmo de cada período.
 */
export async function POST(request: Request) {
  const access = await authorizeApi(request, true);
  if (access.response) return access.response;
  if (!manualAiAllowed()) return fail("Geração manual de IA não habilitada nesta preview.", 403);
  try {
    // o cron não tem pressa: o pacote vai pelo modo em lote, pela metade do preço (AI_BATCH=off volta pra chamada direta)
    const report = await new AIAnalysisService().refreshStalest(access.userId, { batch: process.env.AI_BATCH !== "off" });
    logAi("ai.refresh_run", { report });
    return json({ report });
  } catch (error) {
    logAi("ai.route_failed", { route: "refresh", message: String(error).slice(0, 200) }, "error");
    return fail("A renovação dos textos falhou.", 500);
  }
}
