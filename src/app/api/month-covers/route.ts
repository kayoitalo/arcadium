import { authorizeApi } from "@/lib/security/api-auth";
import { readingNow } from "@/lib/security/visitor-policy";
import { json, fail } from "@/lib/http/api";
import { loadMonthCovers } from "@/modules/statistics/application/month-covers";

export const dynamic = "force-dynamic";

/** O mês corrente dia a dia: quanto tocou e o disco de cada dia, para o calendário de capas. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  try {
    return json(await loadMonthCovers(access.userId, readingNow(access.visitor)));
  } catch {
    return fail("Não consegui montar o mês.", 503);
  }
}
