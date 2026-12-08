import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { normalizeText } from "@/modules/listening/domain/normalization";
import type { ArtistReach, ExternalTrack, SimilarArtist, SimilarArtistProvider } from "../domain/similar-artist-provider.interface";

/*
 * Artistas parecidos e faixas mais ouvidas pelo ListenBrainz, aberto e sem
 * chave. Entra quando o Last.fm passa a cobrar Pro (desde 1º/dez/2026).
 *
 * O ListenBrainz fala por MBID, não por nome: o artista da semente vira MBID
 * pelo que já se sabe (respostas anteriores, o banco) e, por último, por uma
 * busca no MusicBrainz que só aceita nome idêntico e único.
 *
 * As faixas mais ouvidas vêm da API principal, que passou a pedir token
 * (LISTENBRAINZ_TOKEN) pra artista fora do cache deles; sem token, parte
 * dos artistas volta sem faixa. Os parecidos vêm do labs, que é aberto.
 *
 * Alcance (ouvintes) fica de fora de propósito: a plateia do ListenBrainz é
 * dezenas de vezes menor que a do Last.fm, e a régua de fama foi calibrada na
 * do Last.fm. Sem o número, a fama fica neutra, em vez de todo mundo parecer
 * desconhecido.
 */

export const SIMILAR_ARTISTS_ALGORITHM = "session_based_days_7500_session_300_contribution_5_threshold_10_limit_100_filter_True_skip_30";

const mbid = z.string().uuid().transform((id) => id.toLowerCase());
const similarRow = z.object({ artist_mbid: mbid, name: z.string().trim().min(1), score: z.number().finite().nonnegative(), reference_mbid: mbid.optional() });
const topRow = z.object({
  recording_name: z.string().trim().min(1),
  artist_name: z.string().trim().min(1),
  artist_mbids: z.array(z.string()).nullish(),
  artists: z.array(z.object({ artist_credit_name: z.string(), artist_mbid: z.string().nullish() })).nullish(),
});

/** Os parecidos na ordem do provedor, com o match de 0 a 1 relativo ao mais próximo. */
export function parseSimilarArtists(payload: unknown, referenceMbid: string, limit: number): { artists: SimilarArtist[]; mbids: Array<[string, string]> } {
  const rows = Array.isArray(payload) ? payload : [];
  const reference = referenceMbid.toLowerCase();
  const seen = new Set<string>();
  const valid: Array<z.output<typeof similarRow>> = [];
  for (const value of rows) {
    const parsed = similarRow.safeParse(value);
    if (!parsed.success) continue;
    const row = parsed.data;
    if ((row.reference_mbid && row.reference_mbid !== reference) || row.artist_mbid === reference) continue;
    const key = row.name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    valid.push(row);
  }
  const top = Math.max(0, ...valid.map((row) => row.score));
  const chosen = valid.slice(0, Math.max(0, limit));
  return {
    artists: chosen.map((row) => ({ name: row.name, match: top > 0 ? Math.min(1, row.score / top) : 0, rawMatch: row.score })),
    mbids: valid.map((row) => [row.name, row.artist_mbid]),
  };
}

/**
 * As faixas mais ouvidas do artista, sem repetir o título. Só as em que ele
 * é o primeiro do crédito: participação ("Get Lucky" no topo do Nile
 * Rodgers) é faixa de outro, e quem gosta de Daft Punk já conhece. O nome
 * que volta é o que foi pedido, já que o MBID confirma que é ele.
 */
export function parseTopRecordings(payload: unknown, artistMbid: string, limit: number, artistName?: string): ExternalTrack[] {
  const rows = Array.isArray(payload) ? payload : [];
  const target = artistMbid.toLowerCase();
  const seen = new Set<string>();
  const tracks: ExternalTrack[] = [];
  for (const value of rows) {
    if (tracks.length >= limit) break;
    const parsed = topRow.safeParse(value);
    if (!parsed.success) continue;
    const row = parsed.data;
    const credited = row.artists ?? [];
    const owners = (row.artist_mbids ?? credited.map((artist) => artist.artist_mbid ?? "")).map((id) => id.toLowerCase());
    if (owners[0] !== target) continue;
    const key = normalizeText(row.recording_name);
    if (seen.has(key)) continue;
    seen.add(key);
    tracks.push({ artistName: artistName?.trim() || credited[0]?.artist_credit_name?.trim() || row.artist_name, trackName: row.recording_name });
  }
  return tracks;
}

/** O MBID do artista pela busca do MusicBrainz: só quando um e só um tem exatamente esse nome. */
export function pickExactArtist(payload: unknown, artistName: string): string | null {
  const artists = (payload as { artists?: Array<{ id?: string; name?: string }> })?.artists ?? [];
  const target = normalizeText(artistName);
  const exact = artists.filter((artist) => artist.id && normalizeText(artist.name ?? "") === target);
  return exact.length === 1 ? exact[0].id!.toLowerCase() : null;
}

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_LIMIT = 256;
const MBID_LIMIT = 2_000;
const cache = new Map<string, { value: unknown; expiresAt: number }>();
/** Nome normalizado → MBID (ou null: procurado e não achado). Vale pro processo inteiro. */
const knownMbids = new Map<string, string | null>();
let queue: Promise<unknown> = Promise.resolve();
let nextAt = 0;
let nextMusicBrainzAt = 0;
let unavailableUntil = 0;

function remember(key: string, value: unknown) {
  cache.delete(key);
  cache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
}

function learnMbid(name: string, id: string | null) {
  const key = normalizeText(name);
  if (id === null && knownMbids.get(key)) return;
  knownMbids.delete(key);
  knownMbids.set(key, id);
  while (knownMbids.size > MBID_LIMIT) knownMbids.delete(knownMbids.keys().next().value!);
}

/** Só pros testes. */
export function resetListenBrainzSimilarState() {
  cache.clear(); knownMbids.clear(); queue = Promise.resolve(); nextAt = 0; nextMusicBrainzAt = 0; unavailableUntil = 0;
}

/** O MBID que o histórico e o enriquecimento já gravaram; homônimos com MBIDs diferentes não decidem nada. */
async function mbidFromDatabase(artistName: string): Promise<string | null> {
  const rows = await prisma.artist.findMany({
    where: { normalizedName: normalizeText(artistName), mbid: { not: null }, metadataStatus: { not: "IDENTITY_REVIEW" } },
    select: { mbid: true },
    take: 5,
  });
  const distinct = new Set(rows.map((row) => row.mbid!.toLowerCase()));
  return distinct.size === 1 ? [...distinct][0] : null;
}

export class ListenBrainzSimilarArtistProvider implements SimilarArtistProvider {
  private diagnostics = { externalAttempts: 0, cacheHits: 0, failures: 0, coalesced: 0, skippedAfterFailure: 0, deadlineStops: 0, proRequired: 0 };
  private deadline = Infinity;
  private pending = new Map<string, Promise<unknown>>();
  private userAgent: string;
  private musicBrainzAgent: string;
  private token: string;

  constructor(private options: { findMbid?: (artistName: string) => Promise<string | null>; minIntervalMs?: number; musicBrainzIntervalMs?: number; token?: string } = {}) {
    this.userAgent = process.env.LISTENBRAINZ_USER_AGENT || "Arcadium/0.1 (https://github.com/kayoitalo/arcadium)";
    this.musicBrainzAgent = process.env.MUSICBRAINZ_USER_AGENT || this.userAgent;
    this.token = options.token ?? process.env.LISTENBRAINZ_TOKEN ?? "";
  }

  isConfigured(): boolean { return true; }
  beginDiscoveryWindow(durationMs: number) { this.deadline = Date.now() + Math.max(0, durationMs); }
  getDiagnostics() { return { ...this.diagnostics }; }

  async getSimilarArtists(artistName: string, limit: number): Promise<SimilarArtist[]> {
    const id = await this.resolveMbid(artistName);
    if (!id) return [];
    const params = new URLSearchParams({ artist_mbids: id, algorithm: SIMILAR_ARTISTS_ALGORITHM });
    const payload = await this.request(`https://labs.api.listenbrainz.org/similar-artists/json?${params}`);
    if (payload === null) return [];
    const { artists, mbids } = parseSimilarArtists(payload, id, limit);
    for (const [name, artistMbid] of mbids) learnMbid(name, artistMbid);
    return artists;
  }

  async getTopTracks(artistName: string, limit: number): Promise<ExternalTrack[]> {
    const id = await this.resolveMbid(artistName);
    if (!id) return [];
    const payload = await this.request(`https://api.listenbrainz.org/1/popularity/top-recordings-for-artist/${id}`);
    return payload === null ? [] : parseTopRecordings(payload, id, limit, artistName);
  }

  async getArtistReach(): Promise<ArtistReach | null> {
    return null;
  }

  private async resolveMbid(artistName: string): Promise<string | null> {
    const key = normalizeText(artistName);
    if (!key) return null;
    if (knownMbids.has(key)) return knownMbids.get(key) ?? null;
    const fromDb = await (this.options.findMbid ?? mbidFromDatabase)(artistName).catch(() => null);
    if (fromDb) { learnMbid(artistName, fromDb.toLowerCase()); return fromDb.toLowerCase(); }
    const params = new URLSearchParams({ query: `artist:"${artistName.replace(/"/g, "")}"`, fmt: "json", limit: "5" });
    const url = `https://musicbrainz.org/ws/2/artist?${params}`;
    // o MusicBrainz responde 503 quando está cheio; uma segunda vez, no intervalo deles, costuma passar
    const payload = (await this.request(url, "musicbrainz")) ?? (await this.request(url, "musicbrainz"));
    if (payload === null) return null; // falha passageira não vira "não existe"
    const found = pickExactArtist(payload, artistName);
    learnMbid(artistName, found);
    return found;
  }

  /** Uma tentativa, prazo curto, em fila: o Descobrir prefere uma sugestão a menos a segurar a página. */
  private async request(url: string, host: "listenbrainz" | "musicbrainz" = "listenbrainz"): Promise<unknown | null> {
    const saved = cache.get(url);
    if (saved && saved.expiresAt > Date.now()) { this.diagnostics.cacheHits++; return saved.value; }
    const running = this.pending.get(url);
    if (running) { this.diagnostics.coalesced++; return running; }
    const task = queue.catch(() => undefined).then(async () => {
      if (Date.now() >= this.deadline) { this.diagnostics.deadlineStops++; return null; }
      if (host === "listenbrainz" && unavailableUntil > Date.now()) { this.diagnostics.skippedAfterFailure++; return null; }
      const gap = host === "musicbrainz" ? (this.options.musicBrainzIntervalMs ?? 1_100) : (this.options.minIntervalMs ?? 250);
      const wait = (host === "musicbrainz" ? nextMusicBrainzAt : nextAt) - Date.now();
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      if (host === "musicbrainz") nextMusicBrainzAt = Date.now() + gap; else nextAt = Date.now() + gap;
      this.diagnostics.externalAttempts++;
      try {
        const headers: Record<string, string> = { "User-Agent": host === "musicbrainz" ? this.musicBrainzAgent : this.userAgent, Accept: "application/json" };
        // a API principal do ListenBrainz passou a pedir token em parte das leituras (contra scrapers); o labs, não
        if (this.token && url.startsWith("https://api.listenbrainz.org/")) headers.Authorization = `Token ${this.token}`;
        const response = await fetch(url, { headers, signal: AbortSignal.timeout(6_000) });
        if (!response.ok) {
          this.diagnostics.failures++;
          if (host === "listenbrainz" && (response.status === 429 || response.status >= 500)) {
            const reset = Number(response.headers?.get("X-RateLimit-Reset-In"));
            unavailableUntil = Date.now() + Math.max(30_000, Number.isFinite(reset) ? reset * 1000 : 0);
          }
          // 404 do ListenBrainz é "não conheço esse artista": resposta, não falha passageira
          if (response.status === 404) { remember(url, []); return []; }
          return null;
        }
        const value = await response.json();
        remember(url, value);
        return value;
      } catch {
        this.diagnostics.failures++;
        if (host === "listenbrainz") unavailableUntil = Date.now() + 30_000;
        return null;
      }
    });
    queue = task.catch(() => null);
    this.pending.set(url, task);
    try { return await task; } finally { this.pending.delete(url); }
  }
}
