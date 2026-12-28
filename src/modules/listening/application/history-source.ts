import { prisma } from "@/lib/db/prisma";
import type { ListeningHistoryProvider } from "../domain/listening-provider.interface";
import { ListeningSyncService } from "./sync-service";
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

/** O estado do histórico pra tela de ajustes: de onde vem, quem é e como foi a última busca. */
export async function loadSyncStatus(userId: string) {
  const source = activeHistorySource();
  const connection = await prisma.providerConnection.findUnique({
    where: { userId_provider: { userId, provider: source.provider } },
    select: { username: true, status: true, lastSyncedAt: true, syncRuns: { orderBy: { startedAt: "desc" }, take: 1 } },
  });
  if (!connection) {
    return { provider: source.provider, connection: source.username ? { username: source.username, status: "ACTIVE", lastSyncedAt: null } : null, latestRun: null };
  }
  const { syncRuns, ...details } = connection;
  return { provider: source.provider, connection: details, latestRun: syncRuns[0] ?? null };
}

/**
 * Busca o que é novo no histórico. O usuário do Last.fm vem de quem chama
 * (os ajustes mandam o digitado) ou do que já está ligado, que é o caso da
 * rotina; com o ListenBrainz ativo, vale o da configuração.
 * Devolve null quando não há usuário nenhum pra buscar.
 */
export async function syncHistory(userId: string, requestedUsername?: string) {
  const source = activeHistorySource();
  const username = source.username ?? requestedUsername
    ?? (await prisma.providerConnection.findUnique({ where: { userId_provider: { userId, provider: source.provider } }, select: { username: true } }))?.username;
  if (!username) return null;
  await prisma.providerConnection.upsert({
    where: { userId_provider: { userId, provider: source.provider } },
    update: { username },
    create: { userId, provider: source.provider, username, status: "ACTIVE" },
  });
  const sync = await new ListeningSyncService(historyProvider(source.provider)).runIncrementalSync(userId, source.provider);
  return { success: true, provider: source.provider, user: { id: userId, username }, sync };
}
