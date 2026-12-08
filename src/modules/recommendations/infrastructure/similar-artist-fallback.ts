import { lastFmReadsPaused } from "@/lib/lastfm/pro-gate";
import type { ArtistReach, ExternalTrack, SimilarArtist, SimilarArtistProvider, SimilarTrack } from "../domain/similar-artist-provider.interface";
import { LastFmSimilarArtistProvider } from "./lastfm-similar-adapter";
import { ListenBrainzSimilarArtistProvider } from "./listenbrainz-similar-adapter";

type Diagnostics = ReturnType<NonNullable<SimilarArtistProvider["getDiagnostics"]>> & { proRequired?: number };

/**
 * O Last.fm primeiro, como sempre foi; o ListenBrainz quando o Last.fm está
 * sem chave ou passou a pedir Pro. A troca acontece no meio de uma geração
 * também: a primeira chamada que esbarra no Pro devolve vazio, e a mesma
 * pergunta vai pro ListenBrainz na hora. Assinar o Pro volta ao Last.fm sem
 * deploy, quando a pausa de seis horas vence.
 */
export class FallbackSimilarArtistProvider implements SimilarArtistProvider {
  constructor(
    private primary: SimilarArtistProvider = new LastFmSimilarArtistProvider(),
    private fallback: SimilarArtistProvider = new ListenBrainzSimilarArtistProvider(),
    private primaryBlocked: () => boolean = lastFmReadsPaused,
  ) {}

  private usePrimary(): boolean {
    return this.primary.isConfigured() && !this.primaryBlocked();
  }

  private primaryTrouble(): number {
    const stats = this.primary.getDiagnostics?.() as Diagnostics | undefined;
    return stats ? stats.failures + stats.skippedAfterFailure + (stats.proRequired ?? 0) : 0;
  }

  /**
   * Pergunta ao Last.fm; se voltou vazio porque falhou (o Pro, ou qualquer
   * outra pane, não um "não conheço"), a mesma pergunta vai pro ListenBrainz.
   */
  private async ask<T>(call: (provider: SimilarArtistProvider) => Promise<T[]>): Promise<T[]> {
    if (!this.usePrimary()) return call(this.fallback);
    const before = this.primaryTrouble();
    const result = await call(this.primary);
    if (result.length > 0) return result;
    return this.primaryBlocked() || this.primaryTrouble() > before ? call(this.fallback) : result;
  }

  isConfigured(): boolean {
    return this.primary.isConfigured() || this.fallback.isConfigured();
  }

  getSimilarArtists(artistName: string, limit: number): Promise<SimilarArtist[]> {
    return this.ask((provider) => provider.getSimilarArtists(artistName, limit));
  }

  getTopTracks(artistName: string, limit: number): Promise<ExternalTrack[]> {
    return this.ask((provider) => provider.getTopTracks(artistName, limit));
  }

  async getArtistReach(artistName: string): Promise<ArtistReach | null> {
    return this.usePrimary() ? this.primary.getArtistReach(artistName) : this.fallback.getArtistReach(artistName);
  }

  async getSimilarTracks(artistName: string, trackName: string, limit: number): Promise<SimilarTrack[]> {
    // o ListenBrainz só acha faixas parecidas por MBID da gravação, que pede token pra procurar
    const provider = this.usePrimary() ? this.primary : this.fallback;
    return provider.getSimilarTracks ? provider.getSimilarTracks(artistName, trackName, limit) : [];
  }

  beginDiscoveryWindow(durationMs: number): void {
    this.primary.beginDiscoveryWindow?.(durationMs);
    this.fallback.beginDiscoveryWindow?.(durationMs);
  }

  getDiagnostics(): Diagnostics {
    const empty: Diagnostics = { externalAttempts: 0, cacheHits: 0, failures: 0, coalesced: 0, skippedAfterFailure: 0, deadlineStops: 0, proRequired: 0 };
    const parts = [this.primary.getDiagnostics?.(), this.fallback.getDiagnostics?.()].filter(Boolean) as Diagnostics[];
    return parts.reduce<Diagnostics>((sum, part) => {
      for (const key of Object.keys(empty) as Array<keyof Diagnostics>) sum[key] = (sum[key] ?? 0) + (part[key] ?? 0);
      return sum;
    }, { ...empty });
  }
}
