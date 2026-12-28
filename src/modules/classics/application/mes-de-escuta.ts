import { prisma } from "@/lib/db/prisma";
import { windowOf } from "../domain/calendar";
import { classicByKey } from "../domain/catalog";
import { artistMatches, trackIndex, type DayResult } from "../domain/progress";
import type { DiscoDoDia, EscutaDoDia } from "../domain/dia-de-escuta";
import { edicaoDe } from "./escuta";
import type { ClassicEdition } from "./classics-view";

/*
 * O mês do histórico com o Clássico dentro: o disco que saiu em cada dia e o
 * que foi ouvido por causa dele, o que voltou por conta própria e o resto.
 * As ouvidas do Spotify não passam por aqui: só o placar que já fechou.
 */

interface Saida { inicio: Date; fim: Date; albumKey: string; edition: ClassicEdition; artists: string[] }

/**
 * A escuta de `desde` a `ate`, dia a dia no calendário de quem ouve (`diaDe`),
 * e os discos do Clássico que saíram nesses dias. `agora` é a hora de quem lê:
 * pra visita, horas atrás, e o que aconteceu depois não aparece.
 */
export async function escutaPorDia(userId: string, desde: Date, ate: Date, agora: Date, diaDe: (at: Date) => string): Promise<{ porDia: Map<string, EscutaDoDia>; discos: DiscoDoDia[] }> {
  const rows = (await prisma.classicDay.findMany({
    where: { userId, dayKey: { lte: diaDe(ate) } }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }],
    select: { dayKey: true, slot: true, timezone: true, albumKey: true, edition: true, result: true, createdAt: true },
  })).map((row) => ({ ...row, ...windowOf(row.dayKey, row.timezone) }))
    .filter((row) => row.start <= agora && (row.slot === 0 || row.createdAt <= agora));
  if (!rows.length) return { porDia: new Map(), discos: [] };

  const saidas: Saida[] = rows.flatMap((row) => {
    const edition = edicaoDe(row.edition), album = classicByKey(row.albumKey);
    return edition && album ? [{ inicio: row.start, fim: row.end, albumKey: row.albumKey, edition, artists: [album.artist, edition.artistName] }] : [];
  });
  // o mesmo nome aparece centenas de vezes num mês: cada artista e cada faixa se resolvem uma vez só
  const porArtista = new Map<string, Saida[]>(), porFaixa = new Map<string, Array<{ saida: Saida; i: number }>>();
  const casam = (artist: string, track: string) => {
    const chave = JSON.stringify([artist, track]), sabido = porFaixa.get(chave);
    if (sabido) return sabido;
    let dele = porArtista.get(artist);
    if (!dele) porArtista.set(artist, dele = saidas.filter((saida) => artistMatches([...saida.artists, ...new Set(saida.edition.tracks.flatMap((faixa) => faixa.artist ?? []))], artist)));
    const achadas = dele.flatMap((saida) => { const i = trackIndex(saida.edition.tracks, saida.artists, { artist, track }); return i < 0 ? [] : [{ saida, i }]; });
    porFaixa.set(chave, achadas);
    return achadas;
  };

  const janelaDe = new Date(Math.min(desde.getTime(), ...rows.filter((row) => row.dayKey >= diaDe(desde)).map((row) => row.start.getTime())));
  const eventos = await prisma.listeningEvent.findMany({ where: { userId, playedAt: { gte: janelaDe, lte: ate } }, select: { rawArtistName: true, rawTrackName: true, playedAt: true } });
  const porDia = new Map<string, EscutaDoDia>(), livres = new Map<string, Map<string, number>>(), ouvidas = new Map<string, Set<number>>();
  for (const { rawArtistName: artist, rawTrackName: track, playedAt } of eventos) {
    const achadas = casam(artist, track);
    const doDia = achadas.find(({ saida }) => playedAt >= saida.inicio && playedAt < saida.fim);
    if (doDia) {
      const chave = `${doDia.saida.inicio.getTime()}|${doDia.saida.albumKey}`;
      ouvidas.set(chave, (ouvidas.get(chave) ?? new Set()).add(doDia.i));
    }
    if (playedAt < desde) continue;
    const dia = diaDe(playedAt), conta = porDia.get(dia) ?? { doDia: 0, volta: 0, livre: 0, solto: null };
    porDia.set(dia, conta);
    if (doDia) conta.doDia++;
    else if (achadas.some(({ saida }) => playedAt >= saida.fim)) conta.volta++;
    else {
      conta.livre++;
      const nomes = livres.get(dia) ?? new Map<string, number>();
      livres.set(dia, nomes.set(artist, (nomes.get(artist) ?? 0) + 1));
    }
  }
  for (const [dia, nomes] of livres) {
    const [nome, plays] = [...nomes].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    porDia.get(dia)!.solto = { nome, plays };
  }

  const doMes = rows.filter((row) => row.dayKey >= diaDe(desde));
  const notas = new Map((await prisma.classicReview.findMany({ where: { userId, albumKey: { in: doMes.map((row) => row.albumKey) }, createdAt: { lte: agora } }, select: { albumKey: true, rating: true } })).map((row) => [row.albumKey, row.rating]));
  const discos = doMes.flatMap((row): DiscoDoDia[] => {
    const album = classicByKey(row.albumKey), edition = edicaoDe(row.edition);
    if (!album) return [];
    const aberto = row.end > agora, total = edition?.tracks.length ?? album.tracks;
    const placar = !aberto && row.result && typeof row.result === "object" ? (row.result as unknown as DayResult) : null;
    const heard = placar?.heard ?? ouvidas.get(`${row.start.getTime()}|${row.albumKey}`)?.size ?? 0;
    return [{ dayKey: row.dayKey, slot: row.slot, title: album.title, artist: album.artist, coverUrl: edition?.artworkUrl ?? null,
      ouvidas: heard, total, inteiro: placar?.complete ?? (total > 0 && heard >= total), aberto, nota: notas.get(row.albumKey) ?? null }];
  });
  return { porDia, discos };
}
