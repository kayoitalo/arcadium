import { prisma } from "@/lib/db/prisma";
import { lastFmReadsPaused, readLastFmBody } from "@/lib/lastfm/pro-gate";
import { activeHistorySource } from "./history-source";

export interface LovedTrack { artistName: string; trackName: string }

type RawLoved = { name?: string; artist?: { name?: string; "#text"?: string } };

/** Lê user.getlovedtracks: as faixas com ♥, da mais recente pra trás. */
export function readLovedTracks(payload: unknown): LovedTrack[] {
  const raw = (payload as { lovedtracks?: { track?: RawLoved | RawLoved[] } })?.lovedtracks?.track;
  const list = Array.isArray(raw) ? raw : raw ? [raw] : [];
  return list.flatMap((track) => {
    const artistName = track.artist?.name || track.artist?.["#text"];
    return track.name && artistName ? [{ artistName, trackName: track.name }] : [];
  });
}

type RawFeedback = {
  score?: number;
  track_metadata?: {
    artist_name?: string;
    track_name?: string;
    mbid_mapping?: { artists?: Array<{ artist_credit_name?: string }> | null } | null;
  } | null;
};

/**
 * Lê o feedback do ListenBrainz (com metadata=true): o ♥ de lá é score 1.
 * O artista é o principal, como no histórico: "Kaskade & Punctual feat.
 * Poppy Baskcomb" vira "Kaskade".
 */
export function readListenBrainzLoved(payload: unknown): LovedTrack[] {
  const list = (payload as { feedback?: RawFeedback[] })?.feedback ?? [];
  return list.flatMap((entry) => {
    const meta = entry.track_metadata;
    const trackName = meta?.track_name?.trim();
    const artistName = meta?.mbid_mapping?.artists?.[0]?.artist_credit_name?.trim() || meta?.artist_name?.trim();
    return entry.score === 1 && trackName && artistName ? [{ artistName, trackName }] : [];
  });
}

/** Junta as listas sem repetir a mesma faixa, na ordem em que chegaram. */
export function mergeLoved(...lists: LovedTrack[][]): LovedTrack[] {
  const seen = new Set<string>();
  return lists.flat().filter((track) => {
    const key = `${track.artistName.toLowerCase()}|${track.trackName.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const cache = new Map<string, { at: number; value: LovedTrack[] }>();
/** O ♥ muda pouco: uma consulta a cada seis horas por conta basta. */
const TTL_MS = 6 * 60 * 60 * 1000;

async function fromListenBrainz(username: string): Promise<LovedTrack[]> {
  const headers: Record<string, string> = { "User-Agent": process.env.LISTENBRAINZ_USER_AGENT || "Arcadium/0.1 (https://github.com/kayoitalo/arcadium)", Accept: "application/json" };
  if (process.env.LISTENBRAINZ_TOKEN) headers.Authorization = `Token ${process.env.LISTENBRAINZ_TOKEN}`;
  const params = new URLSearchParams({ score: "1", count: "50", metadata: "true" });
  const response = await fetch(`https://api.listenbrainz.org/1/feedback/user/${encodeURIComponent(username)}/get-feedback?${params}`, {
    headers,
    signal: AbortSignal.timeout(4_000),
    cache: "no-store",
  });
  return response.ok ? readListenBrainzLoved(await response.json()) : [];
}

async function fromLastFm(userId: string): Promise<LovedTrack[]> {
  const apiKey = process.env.LASTFM_API_KEY;
  if (!apiKey || lastFmReadsPaused()) return [];
  const connection = await prisma.providerConnection.findUnique({
    where: { userId_provider: { userId, provider: "lastfm" } },
    select: { username: true },
  });
  if (!connection) return [];
  const params = new URLSearchParams({ method: "user.getlovedtracks", user: connection.username, api_key: apiKey, format: "json", limit: "50" });
  const response = await fetch(`https://ws.audioscrobbler.com/2.0/?${params}`, {
    headers: { "User-Agent": process.env.LASTFM_USER_AGENT || "Arcadium/0.1" },
    signal: AbortSignal.timeout(4_000),
    cache: "no-store",
  });
  const { body, proRequired } = await readLastFmBody(response);
  return response.ok && !proRequired ? readLovedTracks(body) : [];
}

/**
 * As faixas com ♥, da mais recente pra trás: as do ListenBrainz (quando ele
 * é a fonte do histórico) primeiro, depois as do Last.fm, que só responde
 * com Pro desde dezembro de 2026. Uma fonte que falha não derruba a outra;
 * sem nenhuma, lista vazia.
 */
export async function loadLovedTracks(userId: string, now = new Date()): Promise<LovedTrack[]> {
  // o rodízio do dia é do Descobrir (declaredSeeds): aqui vem a lista crua
  const hit = cache.get(userId);
  if (hit && now.getTime() - hit.at < TTL_MS) return hit.value;
  const source = activeHistorySource();
  const [listenBrainz, lastFm] = await Promise.allSettled([
    source.provider === "listenbrainz" && source.username ? fromListenBrainz(source.username) : Promise.resolve([]),
    fromLastFm(userId),
  ]);
  // as duas falharam: não guarda o vazio, a próxima geração tenta de novo
  if (listenBrainz.status === "rejected" && lastFm.status === "rejected") return [];
  const value = mergeLoved(
    listenBrainz.status === "fulfilled" ? listenBrainz.value : [],
    lastFm.status === "fulfilled" ? lastFm.value : [],
  );
  cache.set(userId, { at: now.getTime(), value });
  return value;
}
