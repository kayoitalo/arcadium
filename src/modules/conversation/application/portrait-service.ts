import { prisma } from "@/lib/db/prisma";
import { audicoesDoDia, discosDosArtistas, doDiaPorArtista, type DiscoNoClassico } from "@/modules/classics/application/escuta";
/** O que o artista tem no Clássico: as audições do disco do dia, que não entram na conta, e os discos dele que já saíram. */
interface NoClassico { doDia: number; doDiaRecente: number; discos: DiscoNoClassico[] }
interface PortraitArtist { name: string; plays: number; days: number;
  /** Em quantos dos últimos 30 dias o nome apareceu, no fuso de quem ouve: é o que os risquinhos contam. */
  recentDays: number; firstAt: Date; lastAt: Date }
export class PortraitService {
  async load(userId: string, now = new Date()) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
    let timezone = user?.timezone ?? "America/Sao_Paulo";
    try { new Intl.DateTimeFormat("pt-BR", { timeZone: timezone }); } catch { timezone = "America/Sao_Paulo"; }
    const recent = new Date(now.getTime() - 30 * 86400000); const before = new Date(now.getTime() - 60 * 86400000);
    // o retrato é do que fica: o disco do dia quem escolheu foi o jornal, e só conta quando volta
    const doDia = await audicoesDoDia(userId, undefined, now), fora = doDia.map((play) => play.id);
    const [summary, artists, changes] = await prisma.$transaction([
      prisma.listeningEvent.aggregate({ where: { userId, playedAt: { lte: now } }, _count: { id: true }, _min: { playedAt: true }, _max: { playedAt: true } }),
      prisma.$queryRaw<PortraitArtist[]>`SELECT "rawArtistName" AS "name", COUNT(*)::int AS "plays",
        COUNT(DISTINCT DATE(("playedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timezone}))::int AS "days",
        COUNT(DISTINCT DATE(("playedAt" AT TIME ZONE 'UTC') AT TIME ZONE ${timezone})) FILTER (WHERE "playedAt" >= ${recent})::int AS "recentDays",
        MIN("playedAt") AS "firstAt", MAX("playedAt") AS "lastAt"
        FROM "ListeningEvent" WHERE "userId" = ${userId} AND "playedAt" <= ${now} AND "id" <> ALL(${fora}::text[])
        GROUP BY "rawArtistName" ORDER BY COUNT(*) DESC, "rawArtistName" ASC LIMIT 20`,
      prisma.$queryRaw<Array<{ name: string; current: number; previous: number }>>`SELECT "rawArtistName" AS "name",
        COUNT(*) FILTER (WHERE "playedAt" >= ${recent})::int AS "current",
        COUNT(*) FILTER (WHERE "playedAt" < ${recent})::int AS "previous"
        FROM "ListeningEvent" WHERE "userId" = ${userId} AND "playedAt" >= ${before} AND "playedAt" <= ${now} AND "id" <> ALL(${fora}::text[])
        GROUP BY "rawArtistName" ORDER BY COUNT(*) FILTER (WHERE "playedAt" >= ${recent}) DESC, "rawArtistName" ASC LIMIT 12`,
    ], { isolationLevel: "RepeatableRead" });
    const nomes = [...new Set([...artists, ...changes].map((artist) => artist.name))];
    const desde = doDiaPorArtista(doDia), recentes = doDiaPorArtista(doDia, recent), discos = await discosDosArtistas(userId, nomes, now);
    const classico: Record<string, NoClassico> = Object.fromEntries(nomes.flatMap((nome) => {
      const dele = { doDia: desde.get(nome) ?? 0, doDiaRecente: recentes.get(nome) ?? 0, discos: discos.get(nome) ?? [] };
      return dele.doDia || dele.discos.length ? [[nome, dele]] : [];
    }));
    return { classico, asOf: now.toISOString(), timezone, total: summary._count.id, firstAt: summary._min.playedAt, lastAt: summary._max.playedAt,
      artists, changes, windows: { currentFrom: recent.toISOString(), previousFrom: before.toISOString() } };
  }
}
