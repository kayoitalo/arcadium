import { prisma } from "@/lib/db/prisma";
import { apagaOuvidas } from "@/modules/spotify/application/spotify-connection";

/** Quantas audições recentes vão no arquivo: o resto fica contado, não listado. */
const EXPORT_LIMIT = 5000;

/** Os dados da conta num arquivo: quem é, as conexões e as audições mais recentes. */
export async function exportPersonalData(userId: string) {
  const [user, totalListeningEvents] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      include: { connections: true, listeningEvents: { take: EXPORT_LIMIT, orderBy: { playedAt: "desc" } } },
    }),
    prisma.listeningEvent.count({ where: { userId } }),
  ]);
  if (!user) return null;
  return {
    exportedAt: new Date().toISOString(),
    user: { id: user.id, email: user.email, displayName: user.displayName, timezone: user.timezone, createdAt: user.createdAt },
    connections: user.connections.map((c) => ({ provider: c.provider, username: c.username, status: c.status, lastSyncedAt: c.lastSyncedAt })),
    totalListeningEvents,
    exportedListeningEvents: user.listeningEvents.length,
    exportScope: { kind: "recent-listening-events", limit: EXPORT_LIMIT, discoveryMemory: "/discovery/memory", collection: "/api/collection?download=1" },
    listeningEvents: user.listeningEvents.map((e) => ({
      playedAt: e.playedAt,
      artistName: e.rawArtistName,
      trackName: e.rawTrackName,
      albumName: e.rawAlbumName,
      provider: e.provider,
    })),
  };
}

/**
 * Apaga o histórico e zera as conexões, com o que o Spotify contou no Clássico. Devolve quantas audições saíram,
 * ou null quando uma sincronização está em andamento.
 */
export async function purgeListeningHistory(userId: string): Promise<number | null> {
  return prisma.$transaction(async (tx) => {
    // Sync acquires its lock by updating these same rows. Lock them until
    // all deletes commit, or refuse the purge if a sync already owns them.
    const connections = await tx.$queryRaw<Array<{ status: string }>>`
      SELECT "status" FROM "ProviderConnection" WHERE "userId" = ${userId} ORDER BY "id" FOR UPDATE
    `;
    if (connections.some((connection) => connection.status === "SYNCING")) return null;
    const events = await tx.listeningEvent.deleteMany({ where: { userId } });
    await tx.syncRun.deleteMany({ where: { connection: { userId } } });
    await tx.providerConnection.deleteMany({ where: { userId } });
    await apagaOuvidas(tx, userId);
    return events.count;
  });
}
