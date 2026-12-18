import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { loadYearReview } from "@/modules/statistics/application/year-review";

export const dynamic = "force-dynamic";

/** O ano corrente em capítulos, cada um com a prova medida no banco. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  try {
    return json(await loadYearReview(access.userId));
  } catch {
    return fail("Não consegui juntar o teu ano.", 503);
  }
}
