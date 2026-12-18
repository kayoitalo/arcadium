import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, serverError } from "@/lib/http/api";
import { loadListeningHistory } from "@/modules/listening/application/listening-history";

export const dynamic = "force-dynamic";

const query = z.object({
  page: z.coerce.number().int().catch(1).transform((page) => Math.max(1, page)),
  limit: z.coerce.number().int().catch(20).transform((limit) => Math.min(100, Math.max(10, limit))),
  search: z.string().max(200).catch(""),
  day: z.string().max(10).catch(""),
});

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const params = new URL(request.url).searchParams;
  // cada campo cai no padrão quando vem torto: a lista nunca quebra por um parâmetro
  const parsed = query.parse({ page: params.get("page") ?? "1", limit: params.get("limit") ?? "20", search: params.get("search") ?? "", day: params.get("day") ?? "" });
  try {
    return json(await loadListeningHistory(access.userId, parsed));
  } catch (error) {
    return serverError("history", error, "Não consegui abrir o histórico.");
  }
}
