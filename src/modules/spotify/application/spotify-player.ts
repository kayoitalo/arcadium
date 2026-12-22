import { z } from "zod";
import { editionlessTitle, sameRecordingText } from "@/lib/music/recording-match";
import { spotifyCatalogToken } from "../infrastructure/spotify-catalog-token";
import { spotifyFetch } from "../infrastructure/spotify-http";
import { getValidAccessToken, grantsClassic, markNeedsReauth } from "./spotify-connection";

/**
 * O Spotify no Clássico: o que tocou, o que toca agora, tocar o disco e
 * guardar ele. Só pra mostrar à própria pessoa o disco do dia dela: nada
 * daqui vai pro Gemini, pras leituras ou pra estatística do histórico.
 */

const API = "https://api.spotify.com/v1";
const TIMEOUT_MS = 6_000;

/** Uma faixa tocada no Spotify, pronta pra casar com o disco do dia. */
export interface SpotifyListen {
  artist: string;
  artists: string[];
  track: string;
  /** Quando começou, em segundos UTC. */
  at: number;
  albumId: string | null;
  trackNumber: number;
  discNumber: number;
  durationSec: number;
  /** Tocou com o disco como contexto (não solta, nem de playlist). */
  fromAlbum: boolean;
}

/** O que toca agora no Spotify. */
export interface SpotifyNowPlaying {
  artist: string;
  artists: string[];
  track: string;
  albumId: string | null;
  trackNumber: number;
  discNumber: number;
  progressMs: number;
  durationMs: number;
  isPlaying: boolean;
  fromAlbum: boolean;
}

export interface SpotifyAlbumHit { id: string; uri: string; url: string; name: string; artists: string[]; year: number | null; totalTracks: number; albumType: string }

const trackSchema = z.object({
  name: z.string().min(1),
  duration_ms: z.number().nonnegative(),
  track_number: z.number().int().optional().default(0),
  disc_number: z.number().int().optional().default(1),
  artists: z.array(z.object({ name: z.string() })).min(1),
  album: z.object({ id: z.string().nullish(), uri: z.string().nullish() }).nullish(),
});
const contextSchema = z.object({ type: z.string().nullish(), uri: z.string().nullish() }).nullish();
const recentSchema = z.object({ items: z.array(z.object({ track: z.unknown(), played_at: z.string(), context: contextSchema })) });
const playingSchema = z.object({
  is_playing: z.boolean().optional().default(false),
  progress_ms: z.number().nullish(),
  currently_playing_type: z.string().nullish(),
  item: z.unknown(),
  context: contextSchema,
});
const albumSearchSchema = z.object({ albums: z.object({ items: z.array(z.unknown()) }) });
const albumSchema = z.object({
  id: z.string().min(1), uri: z.string().min(1), name: z.string(), album_type: z.string().optional().default("album"),
  release_date: z.string().nullish(), total_tracks: z.number().int().optional().default(0),
  artists: z.array(z.object({ name: z.string() })), external_urls: z.object({ spotify: z.string().url() }).partial().nullish(),
});

const doDisco = (context: z.infer<typeof contextSchema>, albumUri: string | null | undefined) =>
  Boolean(context?.type === "album" && context.uri && albumUri && context.uri === albumUri);

/**
 * As tocadas recentes, prontas pra casar. O `played_at` vem tratado como o fim
 * da faixa (o Spotify não diz se é começo ou fim; a exportação de dados dele
 * marca o fim): o começo é ele menos a duração. A contagem do Clássico tolera
 * a diferença, e o teste com a conta real compara com o ListenBrainz.
 */
export function readRecentlyPlayed(payload: unknown): SpotifyListen[] {
  const parsed = recentSchema.safeParse(payload);
  if (!parsed.success) return [];
  return parsed.data.items.flatMap((item) => {
    const track = trackSchema.safeParse(item.track), played = Date.parse(item.played_at);
    if (!track.success || Number.isNaN(played)) return [];
    const t = track.data;
    return [{
      artist: t.artists[0].name, artists: t.artists.map((a) => a.name), track: t.name,
      at: Math.round((played - t.duration_ms) / 1000), albumId: t.album?.id ?? null,
      trackNumber: t.track_number, discNumber: t.disc_number, durationSec: Math.round(t.duration_ms / 1000),
      fromAlbum: doDisco(item.context, t.album?.uri),
    }];
  });
}

/** O que toca agora; anúncio, episódio ou nada tocando é null. */
export function readNowPlaying(payload: unknown): SpotifyNowPlaying | null {
  const parsed = playingSchema.safeParse(payload);
  if (!parsed.success || (parsed.data.currently_playing_type && parsed.data.currently_playing_type !== "track")) return null;
  const track = trackSchema.safeParse(parsed.data.item);
  if (!track.success) return null;
  const t = track.data;
  return {
    artist: t.artists[0].name, artists: t.artists.map((a) => a.name), track: t.name, albumId: t.album?.id ?? null,
    trackNumber: t.track_number, discNumber: t.disc_number, progressMs: Math.max(0, parsed.data.progress_ms ?? 0), durationMs: t.duration_ms,
    isPlaying: parsed.data.is_playing, fromAlbum: doDisco(parsed.data.context, t.album?.uri),
  };
}

export function readAlbumSearch(payload: unknown): SpotifyAlbumHit[] {
  const parsed = albumSearchSchema.safeParse(payload);
  if (!parsed.success) return [];
  return parsed.data.albums.items.flatMap((raw) => {
    const album = albumSchema.safeParse(raw);
    if (!album.success) return [];
    const a = album.data, year = a.release_date ? Number(a.release_date.slice(0, 4)) : NaN;
    return [{ id: a.id, uri: a.uri, url: a.external_urls?.spotify ?? `https://open.spotify.com/album/${a.id}`, name: a.name,
      artists: a.artists.map((x) => x.name), year: Number.isFinite(year) ? year : null, totalTracks: a.total_tracks, albumType: a.album_type }];
  });
}

/** O token da pessoa, só se a conexão já tem as permissões do Clássico. */
async function classicToken(userId: string): Promise<string | null> {
  const token = await getValidAccessToken(userId).catch(() => null);
  return token && grantsClassic(token.scope) ? token.accessToken : null;
}

async function call(userId: string, token: string, path: string, init: RequestInit = {}): Promise<Response | null> {
  try {
    const response = await spotifyFetch(`${API}${path}`, {
      ...init, redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json", ...(init.body ? { "Content-Type": "application/json" } : {}) },
    });
    // a pessoa tirou a permissão lá no Spotify: a conexão fica, pedindo pra reconectar
    if (response.status === 401) { await markNeedsReauth(userId); return null; }
    return response;
  } catch {
    return null;
  }
}

/**
 * As últimas 50 tocadas, o máximo que o Spotify entrega; null quando não deu
 * pra ler. Sem cursor: com `after`, um dia de muita música poderia trazer as
 * 50 mais antigas e deixar de fora justo as de agora.
 */
export async function spotifyRecentlyPlayed(userId: string): Promise<SpotifyListen[] | null> {
  const token = await classicToken(userId);
  if (!token) return null;
  const response = await call(userId, token, "/me/player/recently-played?limit=50");
  if (!response?.ok) return null;
  return readRecentlyPlayed(await response.json().catch(() => null));
}

const playingCache = new Map<string, { at: number; value: SpotifyNowPlaying | null }>();
/** A folha pergunta a cada 20 s com a aba à vista; duas abas abertas não dobram a conta. */
const PLAYING_TTL_MS = 8_000;

/**
 * O que toca agora; null quando nada toca (ou a conta não conta o Clássico).
 * Não deu pra ler o Spotify (rede, 5xx, 429) lança, e não fica no cache:
 * quem pergunta precisa distinguir "parou" de "não respondeu".
 */
export async function spotifyNowPlaying(userId: string, now = Date.now()): Promise<SpotifyNowPlaying | null> {
  const hit = playingCache.get(userId);
  if (hit && now - hit.at < PLAYING_TTL_MS) return hit.value;
  const token = await classicToken(userId);
  let value: SpotifyNowPlaying | null = null;
  if (token) {
    const response = await call(userId, token, "/me/player/currently-playing");
    // 204: nada tocando; sem resposta ou outro status: falha, não "parou"
    if (!response || (response.status !== 200 && response.status !== 204)) throw new Error(`Spotify currently-playing ${response?.status ?? "sem resposta"}`);
    value = response.status === 200 ? readNowPlaying(await response.json().catch(() => null)) : null;
  }
  playingCache.set(userId, { at: now, value });
  while (playingCache.size > 50) playingCache.delete(playingCache.keys().next().value!);
  return value;
}

/** Discos do catálogo do Spotify com esse nome e artista, pelo token do app (não precisa da conta da pessoa). */
export async function spotifySearchAlbums(title: string, artist: string): Promise<SpotifyAlbumHit[]> {
  const token = await spotifyCatalogToken();
  const query = new URLSearchParams({ q: `album:${title} artist:${artist}`, type: "album", limit: "10" });
  const response = await spotifyFetch(`${API}/search?${query}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, redirect: "error", signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  // falhou não é "não achou": quem procura tenta de novo depois, em vez de marcar o disco como fora do Spotify
  if (!response.ok) throw new Error(`Spotify search ${response.status}`);
  return readAlbumSearch(await response.json().catch(() => null));
}

export type PlayOutcome = "tocando" | "sem-aparelho" | "premium" | "sem-permissao" | "erro";

const albumTracksSchema = z.object({ items: z.array(z.object({ name: z.string(), uri: z.string().min(1) })) });

/** A faixa com esse nome no disco do Spotify (a lista lida na hora, sem guardar), ou null. */
export function faixaNoDisco(payload: unknown, nome: string): string | null {
  const parsed = albumTracksSchema.safeParse(payload);
  if (!parsed.success) return null;
  // o nome igual primeiro; senão, sem a etiqueta de edição ("- 2023 Remaster") dos dois lados
  const items = parsed.data.items;
  return (items.find((item) => sameRecordingText(nome, item.name)) ?? items.find((item) => sameRecordingText(editionlessTitle(nome), editionlessTitle(item.name))))?.uri ?? null;
}

/**
 * Toca o disco no aparelho que a pessoa está usando, a partir de uma faixa (0 é
 * a primeira). Com o nome da faixa, começa por ela no disco do Spotify, que pode
 * ter outra ordem que a edição (deluxe, remaster); sem achar, vale a posição. Só Premium.
 */
export async function spotifyPlayAlbum(userId: string, albumUri: string, position = 0, nome?: string): Promise<PlayOutcome> {
  const token = await classicToken(userId);
  if (!token) return "sem-permissao";
  let faixa: string | null = null;
  if (nome && position > 0) {
    const tracks = await call(userId, token, `/albums/${encodeURIComponent(albumUri.split(":").pop() ?? "")}/tracks?limit=50`);
    faixa = tracks?.ok ? faixaNoDisco(await tracks.json().catch(() => null), nome) : null;
  }
  const offset = faixa ? { uri: faixa } : { position: Math.max(0, position) };
  const response = await call(userId, token, "/me/player/play", { method: "PUT", body: JSON.stringify({ context_uri: albumUri, offset, position_ms: 0 }) });
  return desfecho(userId, response);
}

function desfecho(userId: string, response: Awaited<ReturnType<typeof call>>): PlayOutcome {
  if (!response) return "erro";
  if (response.ok) { playingCache.delete(userId); return "tocando"; }
  // sem Spotify aberto em lugar nenhum, o play não tem pra onde ir
  if (response.status === 404) return "sem-aparelho";
  if (response.status === 403) return "premium";
  return "erro";
}

/** Toca uma faixa de cada disco, em seguida: a fita do domingo. O disco que não abrir fica de fora. */
export async function spotifyPlayFita(userId: string, itens: Array<{ uri: string; faixa: string; position: number }>): Promise<PlayOutcome> {
  const token = await classicToken(userId);
  if (!token) return "sem-permissao";
  const achadas = await Promise.all(itens.map(async ({ uri, faixa, position }) => {
    const tracks = await call(userId, token, `/albums/${encodeURIComponent(uri.split(":").pop() ?? "")}/tracks?limit=50`);
    const payload = tracks?.ok ? await tracks.json().catch(() => null) : null;
    return faixaNoDisco(payload, faixa) ?? (payload as { items?: Array<{ uri?: string }> } | null)?.items?.[position]?.uri ?? null;
  }));
  const uris = achadas.filter((uri): uri is string => uri !== null);
  if (!uris.length) return "erro";
  const response = await call(userId, token, "/me/player/play", { method: "PUT", body: JSON.stringify({ uris, position_ms: 0 }) });
  return desfecho(userId, response);
}

/** Pausa o que toca no Spotify da pessoa: o visor do Clássico e a Sala param o disco daqui. */
export async function spotifyPause(userId: string): Promise<PlayOutcome | "pausado"> {
  const token = await classicToken(userId);
  if (!token) return "sem-permissao";
  const response = await call(userId, token, "/me/player/pause", { method: "PUT" });
  if (!response) return "erro";
  if (response.ok) { playingCache.delete(userId); return "pausado"; }
  if (response.status === 404) return "sem-aparelho";
  if (response.status === 403) return "premium";
  return "erro";
}

/** Os discos já estão na biblioteca da pessoa? Um por disco, na mesma ordem, numa chamada só; null quando não deu pra saber. */
export async function spotifyAlbumsSaved(userId: string, albumUris: string[]): Promise<Array<boolean | null> | null> {
  if (!albumUris.length) return [];
  const token = await classicToken(userId);
  if (!token) return null;
  const response = await call(userId, token, `/me/library/contains?uris=${albumUris.map(encodeURIComponent).join(",")}`);
  if (!response?.ok) return null;
  const body = await response.json().catch(() => null);
  return Array.isArray(body) ? albumUris.map((_, i) => (typeof body[i] === "boolean" ? body[i] : null)) : null;
}

/** Guarda o disco na biblioteca da pessoa. */
export async function spotifySaveAlbum(userId: string, albumUri: string): Promise<boolean> {
  const token = await classicToken(userId);
  if (!token) return false;
  const response = await call(userId, token, `/me/library?uris=${encodeURIComponent(albumUri)}`, { method: "PUT" });
  return Boolean(response?.ok);
}
