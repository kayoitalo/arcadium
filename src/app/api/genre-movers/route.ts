import { authorizeApi } from "@/lib/security/api-auth";
import { readingNow } from "@/lib/security/visitor-policy";
import { json, fail } from "@/lib/http/api";
import { loadGenreMovers } from "@/modules/statistics/application/genre-movers";

export const dynamic = "force-dynamic";

const clean = (value: string | null) => (value ? value.trim().toLowerCase().slice(0, 60) || null : null);

/** Quem puxou a mudança: ?period=30d&rising=mangue beat&falling=pop. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const params = new URL(request.url).searchParams;
  const period = params.get("period") === "1y" ? "1y" : "30d";
  try {
    return json(await loadGenreMovers(access.userId, period, clean(params.get("rising")), clean(params.get("falling")), readingNow(access.visitor)));
  } catch {
    return fail("Não consegui achar quem puxou a mudança.", 503);
  }
}
