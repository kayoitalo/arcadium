import { prisma } from "@/lib/db/prisma";
import { escutaPorDia } from "@/modules/classics/application/mes-de-escuta";
import { localDay, localDayBounds, type MonthCovers } from "@/modules/statistics/domain/month-calendar";

/*
 * O mês em capas: para cada dia do mês, no fuso de quem ouve, quanto tocou,
 * o disco que mais tocou e o que o Clássico pôs na banca. É prova, não
 * leitura: só conta e ordena. A cor da tela vem das capas que ele entrega.
 */

export async function loadMonthCovers(userId: string, now = new Date(), asked?: string): Promise<MonthCovers> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
  let timezone = user?.timezone ?? "America/Sao_Paulo";
  try { new Intl.DateTimeFormat("pt-BR", { timeZone: timezone }); } catch { timezone = "America/Sao_Paulo"; }
  const today = localDay(now, timezone);
  // mês que ainda não chegou abre no de agora
  const month = asked && asked < today.slice(0, 7) ? asked : today.slice(0, 7);
  const [year, index] = month.split("-").map(Number);
  const start = localDayBounds(`${month}-01`, timezone)!.start;
  const last = localDayBounds(`${month}-${new Date(Date.UTC(year, index, 0)).getUTCDate()}`, timezone)!.end;
  const end = new Date(Math.min(now.getTime(), last.getTime() - 1));
  const format = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" });

  const [rows, classic, oldest] = await Promise.all([prisma.$queryRaw<Array<{ day: string; plays: number; album: string | null; artist: string | null; coverUrl: string | null }>>`
    WITH heard AS (
      SELECT to_char(("playedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timezone}, 'YYYY-MM-DD') AS day,
             "rawAlbumName" AS album, "rawArtistName" AS artist, "albumId"
      FROM "ListeningEvent"
      WHERE "userId" = ${userId} AND "playedAt" >= ${start} AND "playedAt" <= ${end}
    ), totals AS (
      SELECT day, COUNT(*)::int AS plays FROM heard GROUP BY day
    ), ranked AS (
      SELECT day, album, artist, MIN("albumId") AS "albumId",
             ROW_NUMBER() OVER (PARTITION BY day ORDER BY COUNT(*) DESC, album ASC, artist ASC) AS place
      FROM heard WHERE album IS NOT NULL GROUP BY day, album, artist
    )
    SELECT totals.day, totals.plays, ranked.album, ranked.artist, "Album"."coverUrl" AS "coverUrl"
    FROM totals
    LEFT JOIN ranked ON ranked.day = totals.day AND ranked.place = 1
    LEFT JOIN "Album" ON "Album".id = ranked."albumId"
    ORDER BY totals.day ASC`,
    escutaPorDia(userId, start, end, now, (at) => format.format(at)),
    prisma.listeningEvent.findFirst({ where: { userId }, orderBy: { playedAt: "asc" }, select: { playedAt: true } }),
  ]);

  const heard = new Map(rows.filter((row) => row.day.startsWith(month)).map((row) => [row.day, row]));
  // dia com edição e sem nenhuma audição também é um dia do mês: o disco ficou na banca
  const days = [...new Set([...heard.keys(), ...classic.discos.map((disco) => disco.dayKey)])].filter((day) => day.startsWith(month) && day <= today).sort();

  return {
    month, today, timezone, first: oldest ? format.format(oldest.playedAt).slice(0, 7) : month,
    days: days.map((day) => {
      const row = heard.get(day);
      return { day, plays: Number(row?.plays ?? 0), album: row?.album ?? null, artist: row?.artist ?? null, coverUrl: row?.coverUrl ?? null,
        classicos: classic.discos.filter((disco) => disco.dayKey === day), escuta: classic.porDia.get(day) ?? null };
    }),
  };
}
