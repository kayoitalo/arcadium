import { authorizeApi } from "@/lib/security/api-auth";
import { fail, json, serverError } from "@/lib/http/api";
import { manualAiAllowed } from "@/lib/runtime/deployment-policy.mjs";
import { AIAnalysisService } from "@/modules/ai-analysis/application/ai-analysis-service";
import { logAi } from "@/modules/ai-analysis/application/ai-log";
import { LastFmProRequiredError } from "@/modules/listening/infrastructure/lastfm-adapter";
import { syncHistory } from "@/modules/listening/application/history-source";

export const dynamic = "force-dynamic";
/** A busca e, depois dela, uma resposta longa do modelo. */
export const maxDuration = 300;

/**
 * De hora em hora, pelo agendador da Vercel (`schedules` no vercel.json, que
 * manda o CRON_SECRET e nenhum corpo): busca o que tocou e, se a busca deu
 * certo, renova o pacote de textos que mais precisar. Nenhum nome de usuário
 * na resposta. Uma falha responde com erro, pra aparecer no painel.
 */
export async function POST(request: Request) {
  const access = await authorizeApi(request, true);
  if (access.response) return access.response;
  let novas: number;
  try {
    const result = await syncHistory(access.userId);
    if (!result) return fail("Nenhuma fonte de histórico configurada.", 503);
    novas = result.sync.inserted;
  } catch (error) {
    if (error instanceof LastFmProRequiredError) return fail(error.message, 503, { code: error.code });
    return serverError("rotina", error, "Não consegui buscar o histórico agora.");
  }
  if (!manualAiAllowed()) return json({ novas, textos: null });
  try {
    // sem pressa: em lote, pela metade do preço (AI_BATCH=off volta pra chamada direta)
    const report = await new AIAnalysisService().refreshStalest(access.userId, { batch: process.env.AI_BATCH !== "off" });
    logAi("ai.refresh_run", { report });
    return json({ novas, textos: report });
  } catch (error) {
    logAi("ai.route_failed", { route: "rotina", message: String(error).slice(0, 200) }, "error");
    return fail("O histórico entrou, mas a renovação dos textos falhou.", 500);
  }
}
