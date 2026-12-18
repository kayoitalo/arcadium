import { authorizeApi } from "@/lib/security/api-auth";
import { json } from "@/lib/http/api";
import { loadNowPlaying } from "@/modules/listening/application/now-playing";

export const dynamic = "force-dynamic";

/** O que está tocando agora no Last.fm: { playing: null } quando nada toca. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  return json({ playing: await loadNowPlaying(access.userId) });
}
