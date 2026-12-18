import { normalizeText } from "@/modules/listening/domain/normalization";
import { MetadataProvider, EnrichedArtistResult, EnrichedAlbumResult } from "../domain/metadata-provider.interface";
import { ProviderUnavailableError } from "../domain/provider-errors";
import { filterGenreTags } from "../domain/genre-tags";

/** Só os campos que o app lê das respostas do MusicBrainz; o resto é ignorado. */
interface MbCount { name?: string; count?: number }
interface MbArtist {
  id: string;
  name: string;
  country?: string | null;
  type?: string | null;
  disambiguation?: string | null;
  area?: { "iso-3166-1-codes"?: string[] } | null;
  tags?: MbCount[];
  genres?: MbCount[];
}
interface MbRelease {
  id: string;
  title: string;
  date?: string;
  status?: string | null;
  "release-events"?: Array<{ date?: string }>;
  "release-group"?: { id?: string; "primary-type"?: string | null };
}

/** Os mais votados primeiro: é como o MusicBrainz mede o consenso de uma tag. */
const byCount = (entries: MbCount[] | undefined): MbCount[] => [...(entries ?? [])].sort((a, b) => (b.count || 0) - (a.count || 0));

export class MusicBrainzAdapter implements MetadataProvider {
  private lastRequestTime = 0;
  private readonly minDelayMs: number;
  private readonly backoffBaseMs: number;
  private static readonly MAX_ATTEMPTS = 3;
  private readonly userAgent: string;

  /**
   * Os tempos são injetáveis porque a suíte de testes não pode ficar
   * esperando o intervalo real de 1 req/s exigido pelo MusicBrainz.
   */
  constructor(
    userAgent = process.env.MUSICBRAINZ_USER_AGENT || "Arcadium/0.1 ( contato@example.com )",
    timing: { minDelayMs?: number; backoffBaseMs?: number } = {},
  ) {
    this.userAgent = userAgent;
    this.minDelayMs = timing.minDelayMs ?? 1100;
    this.backoffBaseMs = timing.backoffBaseMs ?? 1200;
  }

  private async throttle(): Promise<void> {
    const now = Date.now();
    const elapsed = now - this.lastRequestTime;
    if (elapsed < this.minDelayMs) {
      await new Promise((resolve) => setTimeout(resolve, this.minDelayMs - elapsed));
    }
    this.lastRequestTime = Date.now();
  }

  /**
   * O MusicBrainz derruba conexões ociosas e responde 503 quando o
   * limite de 1 req/s é ultrapassado. Os dois casos são temporários e
   * merecem nova tentativa; o que não pode acontecer é virarem "não
   * encontrado", porque aí a entidade é aposentada como FAILED.
   */
  private async requestJson<T = unknown>(url: string, entityName: string, timing?: { attempts: number; timeoutMs: number }): Promise<T | null> {
    let lastCause: unknown;
    const attempts = timing?.attempts ?? MusicBrainzAdapter.MAX_ATTEMPTS;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      await this.throttle();

      try {
        const response = await fetch(url, {
          headers: { "User-Agent": this.userAgent, Accept: "application/json" },
          signal: AbortSignal.timeout(timing?.timeoutMs ?? 12_000),
        });

        if (response.ok) return await response.json();

        // 404 é resposta legítima: a entidade não existe lá.
        if (response.status === 404) return null;

        if (response.status === 503 || response.status === 429 || response.status >= 500) {
          lastCause = new Error(`HTTP ${response.status}`);
          console.warn(
            `[MusicBrainz] HTTP ${response.status} em "${entityName}" (tentativa ${attempt + 1}/${attempts})`
          );
          if (!timing || attempt + 1 < attempts) await this.backoff(attempt);
          continue;
        }

        console.warn(`[MusicBrainz] HTTP ${response.status} em "${entityName}"`);
        return null;
      } catch (error) {
        lastCause = error;
        console.warn(
          `[MusicBrainz] falha de rede em "${entityName}" (tentativa ${attempt + 1}/${attempts})`
        );
        if (!timing || attempt + 1 < attempts) await this.backoff(attempt);
      }
    }

    throw new ProviderUnavailableError(entityName, lastCause);
  }

  async releaseWithRecordingCredits(releaseId: string, timeoutMs: number): Promise<unknown> {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(releaseId)) return null;
    const url = `https://musicbrainz.org/ws/2/release/${releaseId}?inc=recordings+artist-credits+recording-level-rels+artist-rels&fmt=json`;
    return this.requestJson(url, "créditos da jornada semanal", { attempts: 1, timeoutMs });
  }

  private async backoff(attempt: number): Promise<void> {
    const wait = this.backoffBaseMs * 2 ** attempt + Math.random() * (this.backoffBaseMs / 3);
    await new Promise((resolve) => setTimeout(resolve, wait));
  }

  async searchArtist(artistName: string, expectedMbid?: string | null): Promise<EnrichedArtistResult | null> {
    if (!artistName || !artistName.trim()) return null;

    const normalizedTarget = normalizeText(artistName);
    const url = expectedMbid
      ? `https://musicbrainz.org/ws/2/artist/${encodeURIComponent(expectedMbid)}?inc=genres&fmt=json`
      : `https://musicbrainz.org/ws/2/artist?query=artist:${encodeURIComponent(artistName)}&fmt=json`;

    const data = await this.requestJson<MbArtist & { artists?: MbArtist[] }>(url, artistName);
    if (!data) return null;

    {
      const artists = expectedMbid ? (data.id === expectedMbid ? [data] : []) : (data.artists || []);
      if (artists.length === 0) return null;

      // A search score or substring is not identity. Homonyms require evidence
      // that this name-only search does not carry.
      const exact = artists.filter((item) => normalizeText(item.name || "") === normalizedTarget);
      if (exact.length !== 1) return null;

      const bestMatch = exact[0];

      const country = bestMatch.country || bestMatch.area?.["iso-3166-1-codes"]?.[0] || null;
      const type = bestMatch.type || null;
      const disambiguation = bestMatch.disambiguation || null;
      const tags = await this.resolveGenres(bestMatch);

      return {
        mbid: bestMatch.id,
        name: bestMatch.name,
        country,
        type,
        disambiguation,
        tags,
        // Text compatibility for legacy callers, not a probability of identity.
        score: 1,
      };
    }
  }

  /**
   * A busca só traz `tags`, que é folksonomia. Uma consulta extra pelo
   * MBID traz `genres`, que é a lista curada do MusicBrainz — é ela que
   * deve virar gênero na interface. As tags ficam só como plano B,
   * peneiradas, para artistas que ninguém classificou ainda.
   */
  private async resolveGenres(bestMatch: MbArtist): Promise<string[]> {
    const fallback = filterGenreTags(byCount(bestMatch.tags).map((tag) => String(tag.name || ""))).slice(0, 5);

    try {
      const detail = Array.isArray(bestMatch.genres) ? bestMatch : await this.requestJson<MbArtist>(
        `https://musicbrainz.org/ws/2/artist/${bestMatch.id}?inc=genres&fmt=json`,
        bestMatch.name || bestMatch.id
      );

      const curated = byCount(detail?.genres)
        .map((genre) => String(genre.name || "").toLowerCase())
        .filter(Boolean)
        .slice(0, 5);

      return curated.length > 0 ? curated : fallback;
    } catch {
      // provedor fora no detalhe não invalida o que já achamos na busca
      return fallback;
    }
  }

  async searchAlbum(albumName: string, artistMbid?: string): Promise<EnrichedAlbumResult | null> {
    if (!albumName || !albumName.trim()) return null;

    let query = `release:${encodeURIComponent(albumName)}`;
    if (artistMbid) {
      query += `%20AND%20arid:${artistMbid}`;
    }
    const url = `https://musicbrainz.org/ws/2/release?query=${query}&fmt=json`;

    const data = await this.requestJson<{ releases?: MbRelease[] }>(url, albumName);
    if (!data) return null;

    {
      const releases = data.releases || [];
      if (releases.length === 0) return null;

      const first = releases[0];
      const dateStr = first.date || first["release-events"]?.[0]?.date || "";
      const yearMatch = dateStr.match(/\b(19\d\d|20\d\d)\b/);
      const releaseYear = yearMatch ? parseInt(yearMatch[1], 10) : null;
      const primaryType = first["release-group"]?.["primary-type"] || first.status || null;

      return {
        mbid: first.id,
        releaseGroupMbid: first["release-group"]?.id || null,
        title: first.title,
        releaseYear,
        primaryType,
      };
    }
  }
}
