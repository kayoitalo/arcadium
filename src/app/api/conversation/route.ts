import { after } from "next/server";
import { authorizeApi } from "@/lib/security/api-auth";
import { readingNow } from "@/lib/security/visitor-policy";
import { json, fail } from "@/lib/http/api";
import { AIAnalysisService } from "@/modules/ai-analysis/application/ai-analysis-service";
import { logAi } from "@/modules/ai-analysis/application/ai-log";
import { ConversationService } from "@/modules/conversation/application/conversation-service";
import { automaticAiAllowed } from "@/lib/runtime/deployment-policy.mjs";
import { EditorialService } from "@/modules/conversation/application/editorial-service";
import { momentsUntil } from "@/modules/conversation/domain/visitor-moments";

export const dynamic = "force-dynamic";

/** A renovação agendada roda depois da resposta e pode levar um minuto. */
export const maxDuration = 180;

/**
 * A conversa da tela inicial: leituras de várias janelas, cada uma com a
 * prova que cita. Responde com o que já está escrito; se alguma janela
 * precisa de leitura nova, pede uma — só uma por visita — depois da
 * resposta, como o cron faz.
 */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const userId = access.userId;
  const params = new URL(request.url).searchParams;
  try {
    // ?scope=lasting: as leituras do ano e de tudo, que moram no retrato
    const scope = params.get("scope") === "lasting" ? "lasting" : "recent";
    const { view, refresh } = await new ConversationService().load(userId, scope);
    // a visita lê o que já foi escrito: nunca gasta a cota de IA do dono
    const writing = automaticAiAllowed() && !access.visitor;
    if (refresh && writing) {
      after(() => new AIAnalysisService().refreshPack(userId, refresh).catch((error) =>
        logAi("ai.background_failed", { kind: `PACK:${refresh}`, message: String(error).slice(0, 200) }, "error")));
    }
    // na visita, o que tocou nas últimas horas fica de fora
    const aberta = access.visitor ? { ...view, moments: momentsUntil(view.moments, readingNow(true)) } : view;
    const presented = await new EditorialService().present(userId, aberta, params.get("revisit") === "1", !access.visitor);
    return json(writing ? presented : { ...presented, writing: false });
  } catch (error) {
    logAi("ai.route_failed", { route: "conversation", message: String(error).slice(0, 200) }, "error");
    return fail("Não foi possível montar a conversa.", 500);
  }
}
