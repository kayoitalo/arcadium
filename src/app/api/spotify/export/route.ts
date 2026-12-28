import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail, readJson, serverError } from "@/lib/http/api";
import { SpotifyService } from "@/modules/spotify/application/spotify-service";
import { getValidAccessToken, recheckConnection } from "@/modules/spotify/application/spotify-connection";
import { isSpotifyAuthError } from "@/modules/spotify/domain/spotify-errors";

const spotifyService = new SpotifyService();
const name = z.string().trim().min(1).max(500);
const exportRequest = z.object({
  tracks: z.array(z.object({ trackName: name, artistName: name })).min(1).max(200),
  customTitle: z.string().trim().max(100).optional(),
});

export async function POST(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const userId = access.userId;
  const body = await readJson(request, exportRequest);
  if (!body) return fail("Envie ao menos uma faixa para exportar.", 400, { success: false });
  let token: string | undefined;
  try {
    // O token vem da conexão guardada, nunca do cliente: um token de acesso
    // trafegando pelo corpo do POST é credencial exposta à toa.
    const connection = await getValidAccessToken(userId);
    token = connection?.accessToken;
    const data = await spotifyService.exportTracks(body.tracks, connection?.accessToken, connection?.spotifyUserId, body.customTitle);
    return json({ success: true, data });
  } catch (error) {
    if (isSpotifyAuthError(error)) {
      // o acesso pode só ter caído antes da hora: renovado, é só pedir de novo
      if (token && await recheckConnection(userId, token)) {
        return fail("O Spotify derrubou o acesso no meio. Já renovei: tenta de novo.", 503, { success: false });
      }
      return fail("O Spotify recusou a autorização. Reconecte sua conta em Ajustes e tente de novo.", 409, { success: false });
    }
    return serverError("spotify.export", error, "Não foi possível exportar.");
  }
}
