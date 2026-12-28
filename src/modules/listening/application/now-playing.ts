import { prisma } from "@/lib/db/prisma";
import { lastFmReadsPaused, readLastFmBody } from "@/lib/lastfm/pro-gate";
import { normalizeText } from "../domain/normalization";
import { activeHistorySource } from "./history-source";

/** O que está tocando agora, se estiver. */
export interface NowPlaying {
  track: string;
  artist: string;
  album: string | null;
  coverUrl: string | null;
}

type RecentTrack = {
  name?: string;
  artist?: { "#text"?: string; name?: string };
  album?: { "#text"?: string };
  image?: Array<{ size?: string; "#text"?: string }>;
  "@attr"?: { nowplaying?: string };
};

/** Lê a primeira faixa de user.getrecenttracks: só vale se o Last.fm a marcar como tocando agora. */
export function readNowPlaying(payload: unknown): NowPlaying | null {
  const raw = (payload as { recenttracks?: { track?: RecentTrack | RecentTrack[] } })?.recenttracks?.track;
  const first = Array.isArray(raw) ? raw[0] : raw;
  if (!first || first["@attr"]?.nowplaying !== "true" || !first.name) return null;
  const artist = first.artist?.["#text"] || first.artist?.name;
  if (!artist) return null;
  const images = first.image ?? [];
  const cover = [...images].reverse().find((image) => image["#text"])?.["#text"] ?? null;
  // a estrela cinza do Last.fm é "sem capa", não capa
  const coverUrl = cover && !cover.includes("2a96cbd8b46e442fc41c2b86b821562f") ? cover : null;
  return { track: first.name, artist, album: first.album?.["#text"] || null, coverUrl };
}

type PlayingListen = {
  track_metadata?: {
    artist_name?: string;
    track_name?: string;
    release_name?: string | null;
    additional_info?: { artist_names?: string[] | null; release_mbid?: string | null } | null;
    mbid_mapping?: { release_mbid?: string | null } | null;
  };
};

/**
 * Lê /1/user/{usuário}/playing-now do ListenBrainz. O artista é o principal,
 * como no histórico (ver toListenItem); a capa vem do Cover Art Archive
 * quando o ListenBrainz já sabe o lançamento, senão fica pra quem chamou.
 */
export function readListenBrainzPlayingNow(payload: unknown): NowPlaying | null {
  const listens = (payload as { payload?: { listens?: PlayingListen[] } })?.payload?.listens;
  const meta = listens?.[0]?.track_metadata;
  const track = meta?.track_name?.trim();
  const artist = meta?.additional_info?.artist_names?.[0]?.trim() || meta?.artist_name?.trim();
  if (!track || !artist) return null;
  const releaseMbid = meta?.mbid_mapping?.release_mbid || meta?.additional_info?.release_mbid;
  return {
    track,
    artist,
    album: meta?.release_name?.trim() || null,
    coverUrl: releaseMbid ? `https://coverartarchive.org/release/${releaseMbid}/front-250` : null,
  };
}

const cache = new Map<string, { at: number; value: NowPlaying | null }>();
/** Uma consulta por minuto por conta, no máximo: a tela pergunta de minuto em minuto. */
const TTL_MS = 45_000;

/** A capa que o enriquecimento já gravou pro disco, se ele já passou por aqui. */
async function savedCover(artist: string, album: string): Promise<string | null> {
  const found = await prisma.album.findFirst({
    where: { normalizedName: normalizeText(album), coverUrl: { not: null }, artist: { normalizedName: normalizeText(artist) } },
    select: { coverUrl: true },
  });
  return found?.coverUrl ?? null;
}

async function fromListenBrainz(username: string): Promise<NowPlaying | null> {
  const headers: Record<string, string> = { "User-Agent": process.env.LISTENBRAINZ_USER_AGENT || "Arcadium/0.1 (https://github.com/kayoitalo/arcadium)", Accept: "application/json" };
  if (process.env.LISTENBRAINZ_TOKEN) headers.Authorization = `Token ${process.env.LISTENBRAINZ_TOKEN}`;
  const response = await fetch(`https://api.listenbrainz.org/1/user/${encodeURIComponent(username)}/playing-now`, {
    headers,
    signal: AbortSignal.timeout(3_000),
    cache: "no-store",
  });
  if (!response.ok) return null;
  const value = readListenBrainzPlayingNow(await response.json());
  if (value && !value.coverUrl && value.album) value.coverUrl = await savedCover(value.artist, value.album).catch(() => null);
  return value;
}

async function fromLastFm(userId: string): Promise<NowPlaying | null> {
  const apiKey = process.env.LASTFM_API_KEY;
  if (!apiKey || lastFmReadsPaused()) return null;
  const connection = await prisma.providerConnection.findUnique({
    where: { userId_provider: { userId, provider: "lastfm" } },
    select: { username: true },
  });
  if (!connection) return null;
  const params = new URLSearchParams({ method: "user.getrecenttracks", user: connection.username, api_key: apiKey, format: "json", limit: "1" });
  const response = await fetch(`https://ws.audioscrobbler.com/2.0/?${params}`, {
    headers: { "User-Agent": process.env.LASTFM_USER_AGENT || "Arcadium/0.1" },
    signal: AbortSignal.timeout(3_000),
    cache: "no-store",
  });
  const { body, proRequired } = await readLastFmBody(response);
  return response.ok && !proRequired ? readNowPlaying(body) : null;
}

/**
 * O "tocando agora", que a sincronização sempre descartou (ela só grava o
 * que terminou de tocar). Vem da mesma fonte do histórico: com o
 * ListenBrainz ativo, de lá, porque o Last.fm passou a cobrar Pro até pra
 * isso. Consulta leve, sem retentar, com prazo curto. Falhou, a tela só não mostra.
 */
export async function loadNowPlaying(userId: string, now = Date.now()): Promise<NowPlaying | null> {
  const hit = cache.get(userId);
  if (hit && now - hit.at < TTL_MS) return hit.value;
  const source = activeHistorySource();
  let value: NowPlaying | null = null;
  try {
    value = source.provider === "listenbrainz" && source.username ? await fromListenBrainz(source.username) : await fromLastFm(userId);
  } catch {
    value = null;
  }
  cache.set(userId, { at: now, value });
  return value;
}
