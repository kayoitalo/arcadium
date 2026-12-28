import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { previewPath } from "@/lib/music/preview-path";
import { localDayBounds } from "@/modules/statistics/domain/month-calendar";

export interface HistoryQuery {
  page: number;
  limit: number;
  search: string;
  /** Um dia do calendário de capas (AAAA-MM-DD), no fuso de quem ouve. */
  day: string;
}

/**
 * Em que horas do dia a agulha desce. É calculado no banco, sobre o
 * mesmo filtro da listagem, e no fuso do usuário — em UTC a madrugada
 * de quem ouve à noite apareceria no lugar errado.
 */
async function hourHistogram(userId: string, timezone: string, search: string, day: { start: Date; end: Date } | null, before: Date | null): Promise<number[]> {
  const term = `%${search}%`;
  const filter = search
    ? Prisma.sql`AND ("rawArtistName" ILIKE ${term} OR "rawTrackName" ILIKE ${term} OR "rawAlbumName" ILIKE ${term})`
    : Prisma.empty;
  const within = day ? Prisma.sql`AND "playedAt" >= ${day.start} AND "playedAt" < ${day.end}` : Prisma.empty;
  const delayed = before ? Prisma.sql`AND "playedAt" < ${before}` : Prisma.empty;

  const rows = await prisma.$queryRaw<Array<{ hour: number; plays: number }>>`
    SELECT EXTRACT(HOUR FROM ("playedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timezone})::int AS hour,
           COUNT(*)::int AS plays
    FROM "ListeningEvent"
    WHERE "userId" = ${userId} ${filter} ${within} ${delayed}
    GROUP BY 1
  `;

  const buckets = Array.from({ length: 24 }, () => 0);
  for (const row of rows) buckets[row.hour] = Number(row.plays);
  return buckets;
}

/**
 * Tudo que tocou, página a página, com o gráfico das horas sobre o mesmo recorte.
 * Com `before` (a visita), nada a partir dessa hora entra, nem no gráfico.
 */
export async function loadListeningHistory(userId: string, { page, limit, search, day: dayKey }: HistoryQuery, before: Date | null = null) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
  const timezone = user?.timezone ?? "America/Sao_Paulo";
  const term = search.trim();

  // um dia do calendário de capas: o registro e as horas ficam só com ele, no fuso de quem ouve
  const day = localDayBounds(dayKey, timezone);
  const where: Prisma.ListeningEventWhereInput = { userId };
  const end = day && before ? (day.end < before ? day.end : before) : day?.end ?? before;
  if (day || end) where.playedAt = { ...(day ? { gte: day.start } : {}), ...(end ? { lt: end } : {}) };
  if (term) {
    where.OR = [
      { rawArtistName: { contains: term, mode: "insensitive" } },
      { rawTrackName: { contains: term, mode: "insensitive" } },
      { rawAlbumName: { contains: term, mode: "insensitive" } },
    ];
  }

  const [totalItems, events, hours, first] = await Promise.all([
    prisma.listeningEvent.count({ where }),
    prisma.listeningEvent.findMany({
      where,
      orderBy: { playedAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
      select: {
        id: true,
        playedAt: true,
        rawArtistName: true,
        rawTrackName: true,
        rawAlbumName: true,
        provider: true,
        album: { select: { coverUrl: true } },
        track: { select: { id: true, previewUrl: true, appleMusicUrl: true } },
      },
    }),
    hourHistogram(userId, timezone, term, day, before),
    // desde quando ele te conhece: a primeira audição que o histórico tem
    prisma.listeningEvent.findFirst({ where: { userId }, orderBy: { playedAt: "asc" }, select: { playedAt: true } }),
  ]);

  return {
    events: events.map(({ album, track, ...event }) => ({
      ...event,
      coverUrl: album?.coverUrl ?? null,
      // prévia e link vêm do catálogo da Apple, quando a faixa já foi casada
      previewUrl: track?.previewUrl ? previewPath(track.id) : null,
      appleMusicUrl: track?.appleMusicUrl ?? null,
    })),
    page,
    totalPages: Math.ceil(totalItems / limit),
    totalItems,
    hourHistogram: hours,
    since: first?.playedAt ?? null,
    // o fuso das horas do gráfico: a lista agrupa e mostra no mesmo
    timezone,
  };
}
