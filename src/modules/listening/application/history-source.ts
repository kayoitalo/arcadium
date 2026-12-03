import type { ListeningHistoryProvider } from "../domain/listening-provider.interface";
import { LastFmHistoryProvider } from "../infrastructure/lastfm-adapter";
import { ListenBrainzHistoryProvider } from "../infrastructure/listenbrainz-adapter";

export type HistoryProviderName = "lastfm" | "listenbrainz";

/**
 * De onde vem o histórico. Com LISTENBRAINZ_USERNAME, do ListenBrainz: desde
 * 1º de dezembro de 2026 o Last.fm só entrega o histórico a quem tem Pro.
 * Sem ela, do Last.fm, como sempre foi. Tirar a variável volta ao Last.fm;
 * o sync não duplica nas trocas (ver o piso entre fontes no sync-service).
 */
export function activeHistorySource(env: Record<string, string | undefined> = process.env): {
  provider: HistoryProviderName;
  /** Fixo pela configuração; null quando vem da pessoa (o usuário do Last.fm, digitado nos ajustes). */
  username: string | null;
} {
  const listenBrainz = env.LISTENBRAINZ_USERNAME?.trim();
  return listenBrainz ? { provider: "listenbrainz", username: listenBrainz } : { provider: "lastfm", username: null };
}

export function historyProvider(name: HistoryProviderName): ListeningHistoryProvider {
  return name === "listenbrainz" ? new ListenBrainzHistoryProvider() : new LastFmHistoryProvider();
}
