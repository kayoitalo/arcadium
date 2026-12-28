import { authorizeApi } from "@/lib/security/api-auth";
import { readingNow } from "@/lib/security/visitor-policy";
import { json, fail } from "@/lib/http/api";
import { loadYearReview } from "@/modules/statistics/application/year-review";

export const dynamic = "force-dynamic";

/** Um ano em capítulos, cada um com a prova medida no banco: o de `?ano=`, ou o da vez. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const asked = Number(new URL(request.url).searchParams.get("ano") ?? NaN);
  try {
    return json(await loadYearReview(access.userId, readingNow(access.visitor), Number.isInteger(asked) ? asked : undefined));
  } catch {
    return fail("Não consegui juntar o teu ano.", 503);
  }
}
