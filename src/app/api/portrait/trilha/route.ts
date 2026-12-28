import { authorizeApi } from "@/lib/security/api-auth";
import { readingNow } from "@/lib/security/visitor-policy";
import { json, fail } from "@/lib/http/api";
import { loadArtistTrail } from "@/modules/conversation/application/artist-trail";

export const dynamic = "force-dynamic";

/** A trilha do nome escolhido no retrato: ?artista=Pop Smoke. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const artist = new URL(request.url).searchParams.get("artista")?.trim().slice(0, 300);
  if (!artist) return fail("Faltou o nome.", 400);
  try {
    return json(await loadArtistTrail(access.userId, artist, readingNow(access.visitor)));
  } catch {
    return fail("Não consegui seguir a trilha desse nome.", 503);
  }
}
