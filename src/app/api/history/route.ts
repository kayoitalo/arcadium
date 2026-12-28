import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, serverError } from "@/lib/http/api";
import { loadHistoryNotices } from "@/modules/listening/application/history-notices";
import { loadListeningHistory } from "@/modules/listening/application/listening-history";
import { VISITOR_HISTORY_DELAY_MS } from "@/lib/security/visitor-policy";

export const dynamic = "force-dynamic";

const query = z.object({
  page: z.coerce.number().int().catch(1).transform((page) => Math.max(1, page)),
  limit: z.coerce.number().int().catch(20).transform((limit) => Math.min(100, Math.max(10, limit))),
  search: z.string().max(200).catch(""),
  day: z.string().max(10).catch(""),
  notices: z.literal("1").nullable().catch(null),
});

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const params = new URL(request.url).searchParams;
  // cada campo cai no padrão quando vem torto: a lista nunca quebra por um parâmetro
  const parsed = query.parse({ page: params.get("page") ?? "1", limit: params.get("limit") ?? "20", search: params.get("search") ?? "", day: params.get("day") ?? "", notices: params.get("avisos") });
  try {
    // na visita, as últimas horas ficam de fora: o histórico não vira um "o que o dono ouve agora"
    const before = access.visitor ? new Date(Date.now() - VISITOR_HISTORY_DELAY_MS) : null;
    const [history, notices] = await Promise.all([
      loadListeningHistory(access.userId, parsed, before),
      // o aviso é do dono, e se ele falhar a lista vem do mesmo jeito
      parsed.notices && !access.visitor ? loadHistoryNotices(access.userId).catch(() => null) : null,
    ]);
    return json({ ...history, notices });
  } catch (error) {
    return serverError("history", error, "Não consegui abrir o histórico.");
  }
}
