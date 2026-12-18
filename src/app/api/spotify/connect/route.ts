import crypto from "crypto";
import { authorizeApi } from "@/lib/security/api-auth";
import { spotifyStateCookie } from "@/lib/security/spotify-state";
import { json, fail } from "@/lib/http/api";
import { buildAuthorizeUrl, disconnect, getConnectionStatus, isSpotifyConfigured } from "@/modules/spotify/application/spotify-connection";

/** Status da conexão, para a tela de Ajustes saber o que mostrar. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  return json(await getConnectionStatus(access.userId));
}

/** Início do fluxo: leva o navegador para a tela de permissão do Spotify. */
export async function POST(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  if (!isSpotifyConfigured()) return fail((await getConnectionStatus("")).reason ?? "Spotify não configurado.", 400);

  // o state amarra o callback a este navegador e barra CSRF
  const state = crypto.randomBytes(24).toString("base64url");
  const response = json({ authorizeUrl: buildAuthorizeUrl(state) });
  response.cookies.set(spotifyStateCookie(state)!, `${access.userId}:${state}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return response;
}

export async function DELETE(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  await disconnect(access.userId);
  return json({ success: true });
}
