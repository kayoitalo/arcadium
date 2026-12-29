import { z } from "zod";
import { spotifyFetch, SpotifyUnavailable } from "../infrastructure/spotify-http";
import { prisma } from "@/lib/db/prisma";
import type { Prisma } from "@prisma/client";
import { decryptJson, encryptJson, hasEncryptionKey } from "@/lib/security/token-crypto";

const PROVIDER = "spotify";
const AUTHORIZE_URL = "https://accounts.spotify.com/authorize";
const TOKEN_URL = "https://accounts.spotify.com/api/token";

/** Saber se o disco do Clássico já está guardado na biblioteca da pessoa. */
const LIBRARY_SCOPE = "user-library-read";
/**
 * O Clássico: o que tocou e o que toca agora contam o disco do dia; tocar o
 * disco no aparelho da pessoa e guardar ele na biblioteca dela.
 */
const CLASSIC_SCOPES = ["user-read-recently-played", "user-read-currently-playing", "user-read-playback-state", "user-modify-playback-state", "user-library-modify"];
const SPOTIFY_SCOPES = ["playlist-modify-private", "playlist-modify-public", LIBRARY_SCOPE, ...CLASSIC_SCOPES];

const REFRESH_MARGIN_MS = 60_000;

interface StoredTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
  spotifyUserId: string;
  displayName: string;
  /** O que o Spotify de fato concedeu. Conexão antiga não tem. */
  scope?: string;
  /** Quando a pessoa autorizou. Renovar não estende o prazo. Conexão de antes disso não tem. */
  authorizedAt?: number;
}

/** O Spotify pede pra autorizar de novo a cada 6 meses (desde 20/07/2026). */
const AUTHORIZATION_MS = 180 * 86_400_000;
/** As permissões do Clássico só existem desde este dia: quem tem todas autorizou depois. */
const CLASSIC_SCOPES_SINCE = Date.UTC(2026, 11, 14);

/** Até quando a autorização vale. Sem a data guardada, o mais cedo que pode vencer. */
function authorizationEnds(tokens: StoredTokens, connectedAt: Date): Date {
  const since = tokens.authorizedAt ?? Math.max(connectedAt.getTime(), grantsClassic(tokens.scope) ? CLASSIC_SCOPES_SINCE : 0);
  return new Date(since + AUTHORIZATION_MS);
}

/** A conexão já pode ler a biblioteca? Sem o escopo gravado, não: ela é de antes da permissão existir. */
const grantsLibrary = (scope?: string) => (scope ?? "").split(" ").includes(LIBRARY_SCOPE);
/** A conexão já conta o Clássico? Precisa de todas as permissões dele; conexão de antes delas pede pra reconectar. */
export const grantsClassic = (scope?: string) => { const granted = (scope ?? "").split(" "); return CLASSIC_SCOPES.every((s) => granted.includes(s)); };

export interface SpotifyConnectionStatus {
  configured: boolean;
  connected: boolean;
  displayName?: string;
  reason?: string;
  /** Conectado, mas sem a permissão de ler a biblioteca: pede pra reconectar. */
  libraryMissing?: boolean;
  /** Conectado, mas sem as permissões do Clássico: pede pra reconectar. */
  classicMissing?: boolean;
  /** Até quando a autorização vale: depois disso, só reconectando. */
  validUntil?: string;
}

function credentials() {
  return {
    clientId: process.env.SPOTIFY_CLIENT_ID?.trim() ?? "",
    clientSecret: process.env.SPOTIFY_CLIENT_SECRET?.trim() ?? "",
    redirectUri:
      process.env.SPOTIFY_REDIRECT_URI?.trim() ?? "http://127.0.0.1:3000/api/spotify/callback",
  };
}

export function isSpotifyConfigured(): boolean {
  const { clientId, clientSecret } = credentials();
  return Boolean(clientId && clientSecret) && hasEncryptionKey();
}

export function buildAuthorizeUrl(state: string): string {
  const { clientId, redirectUri } = credentials();
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    state,
    scope: SPOTIFY_SCOPES.join(" "),
    show_dialog: "true",
  });
  return `${AUTHORIZE_URL}?${params}`;
}

/** A resposta do /api/token: o refresh_token só vem na troca do código (e às vezes numa renovação). */
const tokenResponse = z.object({
  access_token: z.string().min(1),
  refresh_token: z.string().min(1).optional(),
  expires_in: z.number().positive(),
  scope: z.string().optional(),
});

/** O Spotify disse não pra este token (`invalid_grant`): venceu ou a pessoa tirou a permissão. */
class SpotifyRefused extends Error {}

async function requestTokens(body: URLSearchParams): Promise<z.infer<typeof tokenResponse>> {
  const { clientId, clientSecret } = credentials();
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");

  const response = await spotifyFetch(TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
    signal: AbortSignal.timeout(10_000),
  });

  if (response.status === 429 || response.status >= 500) throw new SpotifyUnavailable();
  const payload = await response.json();
  if (!response.ok) {
    if (payload.error === "invalid_grant") throw new SpotifyRefused("Autorização recusada.");
    throw new Error(payload.error_description ?? payload.error ?? "Troca de token recusada.");
  }
  const tokens = tokenResponse.safeParse(payload);
  if (!tokens.success) throw new Error("Resposta de token inesperada do Spotify.");
  return tokens.data;
}

async function fetchProfile(accessToken: string): Promise<{ id: string; display_name?: string }> {
  const response = await spotifyFetch("https://api.spotify.com/v1/me", {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error("Não foi possível ler o perfil do Spotify.");
  return response.json();
}

export async function completeConnection(userId: string, code: string): Promise<string> {
  const { redirectUri } = credentials();
  const tokens = await requestTokens(
    new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri }),
  );

  if (!tokens.refresh_token) throw new Error("O Spotify não devolveu o token de renovação.");
  const profile = await fetchProfile(tokens.access_token);
  const stored: StoredTokens = {
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: Date.now() + tokens.expires_in * 1000,
    spotifyUserId: profile.id,
    displayName: profile.display_name || profile.id,
    scope: tokens.scope,
    authorizedAt: Date.now(),
  };

  await prisma.providerConnection.upsert({
    where: { userId_provider: { userId, provider: PROVIDER } },
    create: {
      userId,
      provider: PROVIDER,
      username: stored.displayName,
      status: "ACTIVE",
      encryptedTokens: encryptJson(stored),
    },
    update: {
      username: stored.displayName,
      status: "ACTIVE",
      encryptedTokens: encryptJson(stored),
    },
  });

  return stored.displayName;
}

async function readTokens(userId: string): Promise<StoredTokens | null> {
  const connection = await prisma.providerConnection.findUnique({
    where: { userId_provider: { userId, provider: PROVIDER } },
  });
  if (!connection?.encryptedTokens || connection.status !== "ACTIVE") return null;

  try {
    return decryptJson<StoredTokens>(connection.encryptedTokens);
  } catch {
    return null;
  }
}

export async function getValidAccessToken(
  userId: string,
): Promise<Access | null> {
  const stored = await readTokens(userId);
  if (!stored) return null;

  if (stored.expiresAt - REFRESH_MARGIN_MS > Date.now()) {
    return accessOf(stored);
  }

  return renew(userId, stored);
}

type Access = { accessToken: string; spotifyUserId: string; scope?: string };

/**
 * Troca o token de renovação por um acesso novo. Só a recusa do próprio
 * Spotify pede pra reconectar: rede fora, demora, resposta torta ou banco
 * caído passam, e a próxima chamada tenta de novo com o mesmo token.
 */
async function renew(userId: string, stored: StoredTokens): Promise<Access | null> {
  let next: StoredTokens;
  try {
    const refreshed = await requestTokens(
      new URLSearchParams({ grant_type: "refresh_token", refresh_token: stored.refreshToken }),
    );
    next = {
      ...stored,
      accessToken: refreshed.access_token,
      refreshToken: refreshed.refresh_token ?? stored.refreshToken,
      expiresAt: Date.now() + refreshed.expires_in * 1000,
      scope: refreshed.scope ?? stored.scope,
    };
  } catch (error) {
    if (!(error instanceof SpotifyRefused)) {
      if (!(error instanceof SpotifyUnavailable)) console.warn("[Spotify] Não deu pra renovar agora:", error instanceof Error ? error.name : "erro");
      return null;
    }
    // outra chamada pode ter renovado junto e trocado o token: aí o recusado é o velho, e vale o que ela guardou
    const current = await readTokens(userId).catch(() => null);
    if (current && current.refreshToken !== stored.refreshToken) return accessOf(current);
    console.error("[Spotify] Autorização recusada na renovação.");
    await prisma.providerConnection.updateMany({
      where: { userId, provider: PROVIDER },
      data: { status: "NEEDS_REAUTH" },
    }).catch(() => null);
    return null;
  }
  await prisma.providerConnection.update({
    where: { userId_provider: { userId, provider: PROVIDER } },
    data: { encryptedTokens: encryptJson(next) },
  }).catch((error) => console.error("[Spotify] Renovou, mas não guardou:", error instanceof Error ? error.name : "erro"));
  return accessOf(next);
}

const accessOf = (tokens: StoredTokens): Access => ({ accessToken: tokens.accessToken, spotifyUserId: tokens.spotifyUserId, scope: tokens.scope });

export async function getConnectionStatus(userId: string): Promise<SpotifyConnectionStatus> {
  if (!isSpotifyConfigured()) {
    const { clientId, clientSecret } = credentials();
    return {
      configured: false,
      connected: false,
      reason: !clientId || !clientSecret
        ? "Faltam SPOTIFY_CLIENT_ID e SPOTIFY_CLIENT_SECRET."
        : "Falta TOKEN_ENCRYPTION_KEY para guardar o token com segurança.",
    };
  }

  const connection = await prisma.providerConnection.findUnique({
    where: { userId_provider: { userId, provider: PROVIDER } },
  });

  const connected = connection?.status === "ACTIVE" && Boolean(connection.encryptedTokens);
  const tokens = connected ? await readTokens(userId) : null;
  return {
    configured: true,
    connected,
    displayName: connection?.username,
    reason: connection?.status === "NEEDS_REAUTH" ? "A autorização expirou; conecte de novo." : undefined,
    libraryMissing: connected && !grantsLibrary(tokens?.scope),
    classicMissing: connected && !grantsClassic(tokens?.scope),
    validUntil: connection && tokens ? authorizationEnds(tokens, connection.createdAt).toISOString() : undefined,
  };
}

/**
 * O Spotify recusou o acesso (401) antes da hora. Um 401 sozinho não prova que
 * a pessoa tirou a permissão: tenta renovar, e só a recusa da renovação pede
 * pra reconectar. Devolve se ainda dá pra tentar de novo.
 */
export async function recheckConnection(userId: string, refusedToken: string): Promise<boolean> {
  const stored = await readTokens(userId).catch(() => null);
  // outra chamada já renovou: o recusado era o velho
  if (!stored) return false;
  return stored.accessToken !== refusedToken || (await renew(userId, stored)) !== null;
}

/**
 * Desconectar apaga também o que a conta da pessoa trouxe pro Clássico, as
 * faixas ouvidas por lá e as voltas aos discos vindas de lá: os termos dão 5
 * dias, aqui é na hora. O link do disco
 * no Spotify fica, porque vem do catálogo público, procurado com o token do
 * app e sem a conta, e a folha procuraria de novo de qualquer jeito. O placar
 * dos dias que já fecharam fica, é a conta do jornal.
 */
export async function disconnect(userId: string): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.providerConnection.deleteMany({ where: { userId, provider: PROVIDER } });
    await apagaOuvidas(tx, userId);
  });
}

/** O que o Spotify contou no Clássico sai junto com a conexão: as ouvidas de cada dia e as voltas. As do histórico ficam. */
export async function apagaOuvidas(tx: Prisma.TransactionClient, userId: string): Promise<void> {
  await tx.$executeRaw`UPDATE "ClassicDay" SET "spotify" = jsonb_set("spotify", '{ouvidas}', '[]'::jsonb) WHERE "userId" = ${userId} AND "spotify" IS NOT NULL AND jsonb_typeof("spotify") = 'object'`;
  await tx.classicVolta.updateMany({ where: { userId }, data: { spotify: [] } });
}
