import { prisma } from "@/lib/db/prisma";
import { findCopies } from "../domain/same-play";

/*
 * A limpeza do que entrou em dobro antes de o sync aprender a juntar. Primeiro
 * mostra (quantas, desde quando, quais); só apaga quando a pessoa confirma, e
 * só se a conta ainda for a que ela viu.
 */

const SELECT = {
  id: true, playedAt: true, provider: true, rawArtistName: true, rawTrackName: true, rawAlbumName: true,
  track: { select: { durationMs: true } },
} as const;

async function copiesOf(db: Pick<typeof prisma, "listeningEvent">, userId: string) {
  const events = await db.listeningEvent.findMany({ where: { userId }, orderBy: [{ playedAt: "asc" }, { id: "asc" }], select: SELECT });
  const copies = findCopies(events.map((event) => ({
    artist: event.rawArtistName, track: event.rawTrackName, at: Math.floor(event.playedAt.getTime() / 1000),
    durationSec: event.track?.durationMs ? event.track.durationMs / 1000 : null,
  })));
  return { total: events.length, rows: [...copies].sort(([x], [y]) => x - y).map(([copy, original]) => ({ copy: events[copy], original: events[original] })) };
}

export interface RepeatedPlays {
  total: number;
  repeated: number;
  /** Os meses em que elas estão, do mais novo pro mais antigo ("2026-12"). */
  months: Array<{ month: string; plays: number }>;
}

export async function loadRepeatedPlays(userId: string): Promise<RepeatedPlays> {
  const { total, rows } = await copiesOf(prisma, userId);
  const months = new Map<string, number>();
  for (const { copy } of rows) {
    const month = copy.playedAt.toISOString().slice(0, 7);
    months.set(month, (months.get(month) ?? 0) + 1);
  }
  return { total, repeated: rows.length, months: [...months].sort(([x], [y]) => y.localeCompare(x)).map(([month, plays]) => ({ month, plays })) };
}

/** A lista inteira pra guardar antes de apagar: o que sai, e a tocada que fica no lugar. */
export async function exportRepeatedPlays(userId: string) {
  const { rows } = await copiesOf(prisma, userId);
  return {
    exportedAt: new Date().toISOString(),
    repeated: rows.map(({ copy, original }) => ({
      playedAt: copy.playedAt, artistName: copy.rawArtistName, trackName: copy.rawTrackName, albumName: copy.rawAlbumName, provider: copy.provider,
      keeps: { playedAt: original.playedAt, artistName: original.rawArtistName, trackName: original.rawTrackName },
    })),
  };
}

export type RemovalOutcome = { status: "done"; removed: number } | { status: "syncing" } | { status: "changed"; repeated: number };

/** Tira as cópias, se ainda são as `expected` que a pessoa viu. */
export async function removeRepeatedPlays(userId: string, expected: number): Promise<RemovalOutcome> {
  return prisma.$transaction(async (tx) => {
    // a mesma trava do "apagar histórico": nada de limpar no meio de uma busca
    const connections = await tx.$queryRaw<Array<{ status: string }>>`
      SELECT "status" FROM "ProviderConnection" WHERE "userId" = ${userId} ORDER BY "id" FOR UPDATE
    `;
    if (connections.some((connection) => connection.status === "SYNCING")) return { status: "syncing" };
    const { rows } = await copiesOf(tx, userId);
    if (rows.length !== expected) return { status: "changed", repeated: rows.length };
    const { count } = await tx.listeningEvent.deleteMany({ where: { userId, id: { in: rows.map(({ copy }) => copy.id) } } });
    return { status: "done", removed: count };
  }, { timeout: 30_000 });
}
