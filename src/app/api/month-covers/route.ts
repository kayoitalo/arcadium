import { authorizeApi } from "@/lib/security/api-auth";
import { readingNow } from "@/lib/security/visitor-policy";
import { json, fail } from "@/lib/http/api";
import { isMonthKey } from "@/modules/classics/domain/calendar";
import { loadMonthCovers } from "@/modules/statistics/application/month-covers";

export const dynamic = "force-dynamic";

/** O mês dia a dia, o corrente ou o de `?mes=AAAA-MM`: quanto tocou e os discos de cada dia, para o calendário de capas. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const mes = new URL(request.url).searchParams.get("mes");
  if (mes !== null && !isMonthKey(mes)) return fail("Data fora do calendário.", 400);
  try {
    return json(await loadMonthCovers(access.userId, readingNow(access.visitor), mes ?? undefined));
  } catch {
    return fail("Não consegui montar o mês.", 503);
  }
}
