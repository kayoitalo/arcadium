import { authorizeApi } from "@/lib/security/api-auth";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { previewPath } from "@/lib/music/preview-path";
import { localDayBounds } from "@/modules/statistics/domain/month-calendar";
import { VISITOR_HISTORY_DELAY_MS } from "@/lib/security/visitor-policy";

export const dynamic = "force-dynamic";

/**
 * Em que horas do dia a agulha desce. É calculado no banco, sobre o
 * mesmo filtro da listagem, e no fuso do usuário — em UTC a madrugada
 * de quem ouve à noite apareceria no lugar errado.
 */
async function hourHistogram(userId: string, timezone: string, search: string, day: { start: Date; end: Date } | null, before: Date | null): Promise<number[]> {
  const term = `%${search.trim()}%`;
  const filter = search.trim()
    ? Prisma.sql`AND ("rawArtistName" ILIKE ${term} OR "rawTrackName" ILIKE ${term} OR "rawAlbumName" ILIKE ${term})`
    : Prisma.empty;
  const within = day ? Prisma.sql`AND "playedAt" >= ${day.start} AND "playedAt" < ${day.end}` : Prisma.empty;
  const delayed = before ? Prisma.sql`AND "playedAt" < ${before}` : Prisma.empty;

  const rows = await prisma.$queryRaw<Array<{ hour: number; plays: number }>>`
    SELECT EXTRACT(HOUR FROM "playedAt" AT TIME ZONE ${timezone})::int AS hour,
           COUNT(*)::int AS plays
    FROM "ListeningEvent"
    WHERE "userId" = ${userId} ${filter} ${within} ${delayed}
    GROUP BY 1
  `;

  const buckets = Array.from({ length: 24 }, () => 0);
  for (const row of rows) buckets[row.hour] = Number(row.plays);
  return buckets;
}

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const userId = access.userId;
  try {
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(100, Math.max(10, parseInt(searchParams.get("limit") || "20", 10)));
    const search = searchParams.get("search") || "";

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      return NextResponse.json({ events: [], totalPages: 0, totalItems: 0, page, hourHistogram: [], since: null });
    }

    // um dia do calendário de capas: o registro e as horas ficam só com ele, no fuso de quem ouve
    const day = localDayBounds(searchParams.get("day") ?? "", user.timezone);
    // na visita, as últimas horas ficam de fora: o histórico não vira um "o que o dono ouve agora"
    const before = access.visitor ? new Date(Date.now() - VISITOR_HISTORY_DELAY_MS) : null;
    const end = day && before ? (day.end < before ? day.end : before) : day?.end ?? before;
    const where: Prisma.ListeningEventWhereInput = { userId: user.id };
    if (day || end) where.playedAt = { ...(day ? { gte: day.start } : {}), ...(end ? { lt: end } : {}) };
    if (search.trim()) {
      where.OR = [
        { rawArtistName: { contains: search, mode: "insensitive" } },
        { rawTrackName: { contains: search, mode: "insensitive" } },
        { rawAlbumName: { contains: search, mode: "insensitive" } },
      ];
    }

    const totalItems = await prisma.listeningEvent.count({ where });
    const totalPages = Math.ceil(totalItems / limit);

    const [events, hours, first] = await Promise.all([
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
      hourHistogram(user.id, user.timezone, search, day, before),
      // desde quando ele te conhece: a primeira audição que o histórico tem
      prisma.listeningEvent.findFirst({ where: { userId: user.id }, orderBy: { playedAt: "asc" }, select: { playedAt: true } }),
    ]);

    return NextResponse.json({
      events: events.map(({ album, track, ...event }) => ({
        ...event,
        coverUrl: album?.coverUrl ?? null,
        // prévia e link vêm do catálogo da Apple, quando a faixa já foi casada
        previewUrl: track?.previewUrl ? previewPath(track.id) : null,
        appleMusicUrl: track?.appleMusicUrl ?? null,
      })),
      page,
      totalPages,
      totalItems,
      hourHistogram: hours,
      since: first?.playedAt ?? null,
      // o fuso das horas do gráfico: a lista agrupa e mostra no mesmo
      timezone: user.timezone,
    });
  } catch (error) {
    console.error("History API error:", error);
    // a mensagem do banco fica no log: quem chama, visitante inclusive, não vê detalhe interno
    return NextResponse.json({ error: "Não consegui abrir o histórico." }, { status: 500 });
  }
}
