import { prisma } from "@/lib/db/prisma";
import { readDaySpotify } from "@/modules/classics/domain/spotify";
import { getConnectionStatus } from "@/modules/spotify/application/spotify-connection";

/** Menos que isso é a demora normal da busca. */
const LATE_MS = 2 * 60 * 60 * 1000;
/** Quanto antes de vencer ele avisa. */
const NOTICE_MS = 30 * 86_400_000;

export interface HistoryNotices {
  /** O Clássico viu música tocar depois da última que o histórico recebeu: ele está atrasado, não é que nada tocou. */
  late: boolean;
  /** A autorização do Spotify vence até 30 dias: quando. */
  spotifyEnds: string | null;
}

/**
 * O que o dono precisa saber do próprio histórico. O Spotify entra só como
 * relógio (a hora da última faixa que o Clássico contou), nunca como audição.
 */
export async function loadHistoryNotices(userId: string, now = new Date()): Promise<HistoryNotices> {
  const [days, newest, spotify] = await Promise.all([
    prisma.classicDay.findMany({ where: { userId }, orderBy: { dayKey: "desc" }, take: 4, select: { spotify: true } }),
    prisma.listeningEvent.findFirst({ where: { userId }, orderBy: { playedAt: "desc" }, select: { playedAt: true } }),
    getConnectionStatus(userId),
  ]);
  const seen = Math.max(0, ...days.flatMap((day) => readDaySpotify(day.spotify)?.ouvidas.map((heard) => heard.at * 1000) ?? []));
  const ends = spotify.validUntil ? Date.parse(spotify.validUntil) : NaN;
  return {
    late: newest !== null && seen - newest.playedAt.getTime() > LATE_MS,
    spotifyEnds: ends - now.getTime() <= NOTICE_MS ? spotify.validUntil! : null,
  };
}
