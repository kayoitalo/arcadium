import { prisma } from "@/lib/db/prisma";
import { chaveDoDia, windowOf } from "../domain/calendar";
import { classicByKey, type ClassicAlbum } from "../domain/catalog";
import type { DayResult } from "../domain/progress";
import { fechamentos, lerVoltas, type Volta } from "../domain/voltas";
import { edicaoDe } from "./escuta";

/*
 * O ano dos clássicos, pro "Teu ano": quantos discos foram inteiros, os de
 * cinco estrelas, as favoritas e a volta que ninguém esperava. As voltas são
 * só as do histórico; as do Spotify ficam no Clássico.
 */

interface DiscoDoAno { title: string; artist: string; coverUrl: string | null }
interface MesDeClassicos { month: number; sairam: number; inteiros: number; cinco: number; /** O que ficou: a nota mais alta, com as favoritas e o disco inteiro no desempate. */ ficou: DiscoDoAno }
export interface AnoDeClassicos {
  sairam: number; inteiros: number; favoritas: number;
  cinco: DiscoDoAno[];
  meses: MesDeClassicos[];
  /** O disco de quem quase não tocava antes do Clássico e que mais voltou depois do dia dele. */
  volta: (DiscoDoAno & { /** Em quantos dias diferentes voltou. */ dias: number; /** Audições do artista antes de o disco sair. */ antes: number }) | null;
}

/** Quem já tinha tocado mais que isso não é surpresa nenhuma; e uma faixa solta num dia só pode ser o aleatório. */
const MAX_ANTES = 5, MIN_DIAS = 2;

export async function anoDeClassicos(userId: string, year: number, timezone: string, agora: Date): Promise<AnoDeClassicos | null> {
  const rows = (await prisma.classicDay.findMany({
    where: { userId, dayKey: { lte: `${year}-12-31` } }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }],
    select: { id: true, dayKey: true, slot: true, timezone: true, albumKey: true, edition: true, result: true, devolvido: true, createdAt: true },
  })).map((row) => ({ ...row, ...windowOf(row.dayKey, row.timezone) })).filter((row) => row.start <= agora && (row.slot === 0 || row.createdAt <= agora));
  const doAno = rows.filter((row) => row.dayKey.startsWith(`${year}-`));
  if (!doAno.length) return null;

  const [reviews, favoritas, voltaRows] = await Promise.all([
    prisma.classicReview.findMany({ where: { userId, createdAt: { lte: agora } }, select: { albumKey: true, rating: true } }),
    prisma.classicFavorita.findMany({ where: { userId, createdAt: { lte: agora } }, select: { albumKey: true } }),
    prisma.classicVolta.findMany({ where: { userId }, select: { albumKey: true, ouvidas: true } }),
  ]);
  const nota = new Map(reviews.map((row) => [row.albumKey, row.rating ?? 0])), marcadas = new Map<string, number>();
  for (const { albumKey } of favoritas) marcadas.set(albumKey, (marcadas.get(albumKey) ?? 0) + 1);
  const diaDe = chaveDoDia(timezone), fim = `${year}-12-31`;
  const voltas = new Map<string, Volta[]>(voltaRows.map((row) => [row.albumKey, lerVoltas(row.ouvidas).filter((volta) => volta.at * 1000 <= agora.getTime() && diaDe(volta.at) <= fim)]));
  const fecharam = fechamentos(rows.map((row) => {
    const result = row.end <= agora && row.result && typeof row.result === "object" ? (row.result as unknown as DayResult) : null;
    return { id: row.id, albumKey: row.albumKey, dayKey: row.dayKey, ouvidas: result?.ouvidas ?? [], total: edicaoDe(row.edition)?.tracks.length ?? 0, completo: result?.complete ?? false, devolvido: row.devolvido };
  }), voltas, diaDe);

  // o disco devolvido sai duas vezes, mas é um disco só
  const discos = new Map<string, { album: ClassicAlbum; row: (typeof rows)[number]; inteiro: boolean }>();
  for (const row of doAno) {
    const album = classicByKey(row.albumKey);
    if (album) discos.set(album.key, { album, row, inteiro: fecharam.has(row.id) || Boolean(discos.get(album.key)?.inteiro) });
  }
  const lista = [...discos.values()];
  const cartao = ({ album, row }: (typeof lista)[number]): DiscoDoAno => ({ title: album.title, artist: album.artist, coverUrl: edicaoDe(row.edition)?.artworkUrl ?? null });
  const peso = (disco: (typeof lista)[number]) => (nota.get(disco.album.key) ?? 0) * 100 + Math.min(9, marcadas.get(disco.album.key) ?? 0) * 2 + Number(disco.inteiro);
  const cinco = (disco: (typeof lista)[number]) => nota.get(disco.album.key) === 5;
  const porMes = new Map<number, typeof lista>();
  for (const disco of lista) { const month = Number(disco.row.dayKey.slice(5, 7)); porMes.set(month, [...(porMes.get(month) ?? []), disco]); }

  return {
    sairam: lista.length, inteiros: lista.filter((disco) => disco.inteiro).length, favoritas: lista.reduce((soma, { album }) => soma + (marcadas.get(album.key) ?? 0), 0),
    cinco: lista.filter(cinco).map(cartao),
    meses: [...porMes].map(([month, dele]) => ({ month, sairam: dele.length, inteiros: dele.filter((disco) => disco.inteiro).length, cinco: dele.filter(cinco).length,
      ficou: cartao(dele.reduce((melhor, disco) => (peso(disco) >= peso(melhor) ? disco : melhor))) })),
    volta: await voltaImprovavel(userId, lista.map((disco) => ({ ...cartao(disco), inicio: disco.row.start, dias: new Set((voltas.get(disco.album.key) ?? []).filter((volta) => volta.at * 1000 >= disco.row.end.getTime()).map((volta) => diaDe(volta.at))).size }))),
  };
}

async function voltaImprovavel(userId: string, discos: Array<DiscoDoAno & { inicio: Date; dias: number }>): Promise<AnoDeClassicos["volta"]> {
  // numa coletânea não dá pra dizer de quem se trata
  const voltaram = discos.filter((disco) => disco.dias >= MIN_DIAS && !/^v[aá]rios/i.test(disco.artist)).sort((a, b) => b.dias - a.dias).slice(0, 8);
  const contados = await Promise.all(voltaram.map(async (disco) => ({ ...disco,
    antes: await prisma.listeningEvent.count({ where: { userId, playedAt: { lt: disco.inicio }, rawArtistName: { contains: disco.artist, mode: "insensitive" } } }) })));
  const achado = contados.filter((disco) => disco.antes <= MAX_ANTES).sort((a, b) => b.dias - a.dias || a.antes - b.antes)[0];
  return achado ? { title: achado.title, artist: achado.artist, coverUrl: achado.coverUrl, dias: achado.dias, antes: achado.antes } : null;
}
