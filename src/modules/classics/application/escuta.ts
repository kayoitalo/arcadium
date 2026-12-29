import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { recordingText } from "@/lib/music/recording-match";
import { cleanTitle } from "@/lib/music/track-title";
import { chaveDoDia, dayWindow, windowOf } from "../domain/calendar";
import { classicByKey } from "../domain/catalog";
import { trackIndex } from "../domain/progress";
import { acharVoltas, type DiscoPassado } from "../domain/voltas";
import type { ClassicEdition } from "./classics-view";

/*
 * O que o resto do app sabe do Clássico. Toda audição é uma de três: do dia (o
 * disco que o jornal pôs na banca, ouvido no dia dele), volta (o mesmo disco,
 * depois) ou livre. O que mede gosto lê só volta e livre: o disco do dia quem
 * escolheu foi o jornal. O que conta o que tocou (histórico, números, ano)
 * continua com tudo.
 *
 * Tudo sai do histórico (ListenBrainz/Last.fm). As ouvidas do Spotify moram só
 * no Clássico e não passam por aqui, porque daqui saem os números que a IA lê.
 */

export interface AudicaoDoDia { id: string; artist: string; at: Date }

/** O banco aceita uns 32 mil valores por consulta: as mais novas ficam, com folga pro resto da pergunta. */
const MAX_FORA = 20_000;

export const edicaoDe = (raw: unknown): ClassicEdition | null => {
  const edition = raw && typeof raw === "object" ? semNotaDeEdicao(raw as ClassicEdition) : null;
  return edition?.tracks?.length ? edition : null;
};

const limpas = new WeakMap<ClassicEdition, ClassicEdition>();
/** A edição com o nome das faixas sem o "(2005 Remaster)" da loja. Se duas ficariam com o mesmo nome, ficam como vieram. */
export function semNotaDeEdicao(edition: ClassicEdition): ClassicEdition {
  if (!edition.tracks?.length) return edition;
  const pronta = limpas.get(edition);
  if (pronta) return pronta;
  const nomes = edition.tracks.map((track) => cleanTitle(track.name));
  const limpa = { ...edition, tracks: edition.tracks.map((track, i) => (nomes.indexOf(nomes[i]) === nomes.lastIndexOf(nomes[i]) ? { ...track, name: nomes[i] } : track)) };
  limpas.set(edition, limpa);
  return limpa;
}

/** As audições que são o disco do dia no dia dele, entre `desde` e `ate`. */
export async function audicoesDoDia(userId: string, desde = new Date(0), ate = new Date()): Promise<AudicaoDoDia[]> {
  // folga de dois dias pro fuso; o corte de verdade é o da janela, logo abaixo
  const chave = (at: number) => new Date(at).toISOString().slice(0, 10);
  const rows = await prisma.classicDay.findMany({
    where: { userId, NOT: { edition: { equals: Prisma.DbNull } }, dayKey: { gte: chave(Math.max(0, desde.getTime() - 2 * 86_400_000)), lte: chave(ate.getTime() + 2 * 86_400_000) } },
    select: { dayKey: true, timezone: true, albumKey: true, edition: true },
  });
  const discos = rows.flatMap((row) => {
    const edition = edicaoDe(row.edition), album = classicByKey(row.albumKey);
    if (!edition || !album) return [];
    const { start, end } = windowOf(row.dayKey, row.timezone);
    return end > desde && start <= ate ? [{ start, end, tracks: edition.tracks, artists: [album.artist, edition.artistName] }] : [];
  }).sort((a, b) => a.start.getTime() - b.start.getTime());
  if (!discos.length) return [];
  const de = new Date(Math.max(desde.getTime(), discos[0].start.getTime()));
  const events = await prisma.listeningEvent.findMany({
    where: { userId, playedAt: { gte: de, lte: ate } },
    orderBy: { playedAt: "asc" },
    select: { id: true, rawArtistName: true, rawTrackName: true, playedAt: true },
  });
  const achadas: AudicaoDoDia[] = [];
  let primeiro = 0;
  for (const event of events) {
    while (primeiro < discos.length && discos[primeiro].end <= event.playedAt) primeiro++;
    for (let i = primeiro; i < discos.length && discos[i].start <= event.playedAt; i++) {
      if (event.playedAt >= discos[i].end || trackIndex(discos[i].tracks, discos[i].artists, { artist: event.rawArtistName, track: event.rawTrackName }) < 0) continue;
      achadas.push({ id: event.id, artist: event.rawArtistName, at: event.playedAt });
      break;
    }
  }
  return achadas.slice(-MAX_FORA);
}

/** O pedaço do `where` que tira o disco do dia da conta. */
export const semODia = (doDia: Array<{ id: string }>) => (doDia.length ? { id: { notIn: doDia.map((play) => play.id) } } : {});

/** Quantas audições do dia cada artista teve, a partir de uma data. */
export function doDiaPorArtista(doDia: AudicaoDoDia[], desde = new Date(0), ate?: Date): Map<string, number> {
  const contas = new Map<string, number>();
  for (const play of doDia) if (play.at >= desde && (!ate || play.at < ate)) contas.set(play.artist, (contas.get(play.artist) ?? 0) + 1);
  return contas;
}

/** Um disco do Clássico que voltou por conta própria nos últimos dias. */
export interface VoltaRecente {
  albumKey: string; title: string; artist: string; artworkUrl: string | null;
  /** O dia em que ele foi o disco do dia, AAAA-MM-DD. */
  saiuEm: string;
  /** Em quantos dias voltou, quantas audições foram, quantas faixas diferentes e quantas o disco tem. */
  dias: number; audicoes: number; faixas: number; total: number;
  /** Todas as faixas num mesmo dia. */
  inteiro: boolean;
  /** As que voltaram, das mais ouvidas pras menos; `i` é a posição no disco. */
  tracks: Array<{ i: number; track: string; plays: number }>;
  /** Cada dia em que voltou, AAAA-MM-DD, com as faixas dele que tocaram. */
  porDia: Array<{ dia: string; faixas: number[] }>;
  ultima: Date; nota: number | null;
  /** As faixas dele que o leitor marcou como favoritas. */
  favoritas: string[];
  /** A gravação da faixa que mais voltou, pra prévia. */
  trackId: string | null;
}

/** Uma faixa solta pode ser só o aleatório: volta que vira assunto tem três faixas, ou aconteceu em dois dias. */
const MIN_FAIXAS = 3, MIN_DIAS = 2;

/** A volta mais forte dos últimos dias: o disco inteiro, depois mais dias, depois mais faixas. */
export async function voltaDaSemana(userId: string, now = new Date(), dias = 7): Promise<VoltaRecente | null> {
  const rows = await prisma.classicDay.findMany({
    where: { userId, NOT: { edition: { equals: Prisma.DbNull } } },
    orderBy: [{ dayKey: "asc" }, { slot: "asc" }],
    select: { dayKey: true, timezone: true, albumKey: true, edition: true },
  });
  if (!rows.length) return null;
  const ultimo = new Map(rows.map((row) => [row.albumKey, row]));
  const discos: Array<DiscoPassado & { edition: ClassicEdition; saiuEm: string; timezone: string }> = [];
  for (const row of ultimo.values()) {
    const edition = edicaoDe(row.edition), album = classicByKey(row.albumKey);
    // o disco de hoje ainda é do dia, não volta
    if (!edition || !album || row.dayKey >= dayWindow(now, row.timezone).dayKey) continue;
    discos.push({ albumKey: row.albumKey, tracks: edition.tracks, artists: [album.artist, edition.artistName],
      depoisDe: Math.floor(windowOf(row.dayKey, row.timezone).end.getTime() / 1000), edition, saiuEm: row.dayKey, timezone: row.timezone });
  }
  if (!discos.length) return null;
  const desde = new Date(now.getTime() - dias * 86_400_000);
  // uma faixa de mesmo nome no disco do dia (ao vivo, coletânea) não é volta ao outro
  const doDia = await audicoesDoDia(userId, desde, now);
  const events = await prisma.listeningEvent.findMany({
    where: { userId, ...semODia(doDia), playedAt: { gte: desde, lte: now } },
    orderBy: { playedAt: "asc" },
    select: { rawArtistName: true, rawTrackName: true, playedAt: true, trackId: true },
  });
  const voltas = acharVoltas(discos, events.map((event) => ({ artist: event.rawArtistName, track: event.rawTrackName, at: event.playedAt.getTime() / 1000 })));
  const achados = discos.flatMap((disco) => {
    const dele = voltas.get(disco.albumKey) ?? [], diaDe = chaveDoDia(disco.timezone);
    const porDia = new Map<string, Set<number>>(), porFaixa = new Map<number, number>();
    for (const volta of dele) {
      const dia = diaDe(volta.at);
      porDia.set(dia, (porDia.get(dia) ?? new Set()).add(volta.i));
      porFaixa.set(volta.i, (porFaixa.get(volta.i) ?? 0) + 1);
    }
    if (porFaixa.size < MIN_FAIXAS && porDia.size < MIN_DIAS) return [];
    return [{ disco, dele, dias: porDia.size, porDia, porFaixa, inteiro: [...porDia.values()].some((faixas) => faixas.size >= disco.tracks.length) }];
  }).sort((a, b) => Number(b.inteiro) - Number(a.inteiro) || b.dias - a.dias || b.porFaixa.size - a.porFaixa.size || b.dele[b.dele.length - 1].at - a.dele[a.dele.length - 1].at);
  const melhor = achados[0];
  if (!melhor) return null;
  const { disco, dele, porFaixa } = melhor, album = classicByKey(disco.albumKey)!;
  const faixas = [...porFaixa.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0]);
  const [review, favoritas] = await Promise.all([
    prisma.classicReview.findUnique({ where: { userId_albumKey: { userId, albumKey: disco.albumKey } }, select: { rating: true } }),
    prisma.classicFavorita.findMany({ where: { userId, albumKey: disco.albumKey }, orderBy: { faixa: "asc" }, select: { nome: true } }),
  ]);
  const horas = new Set(dele.filter((volta) => volta.i === faixas[0][0]).map((volta) => volta.at));
  return {
    albumKey: disco.albumKey, title: album.title, artist: album.artist, artworkUrl: disco.edition.artworkUrl, saiuEm: disco.saiuEm,
    dias: melhor.dias, audicoes: dele.length, faixas: porFaixa.size, total: disco.tracks.length, inteiro: melhor.inteiro,
    tracks: faixas.map(([i, plays]) => ({ i, track: disco.tracks[i].name, plays })),
    porDia: [...melhor.porDia].sort(([a], [b]) => a.localeCompare(b)).map(([dia, tocadas]) => ({ dia, faixas: [...tocadas].sort((a, b) => a - b) })),
    ultima: new Date(dele[dele.length - 1].at * 1000), nota: review?.rating ?? null, favoritas: favoritas.map((favorita) => favorita.nome),
    trackId: events.find((event) => event.trackId && horas.has(event.playedAt.getTime() / 1000))?.trackId ?? null,
  };
}

/** Um disco que o leitor amou: a favorita marcada nele ou, sem nenhuma, uma faixa do disco de 4 ou 5 estrelas. */
export interface FaixaAmada { artistName: string; trackName: string; region: "classic_favorite" | "classic_album" }

/** De onde o Descobrir pode partir: as favoritas do Clássico, das mais novas pras mais antigas, e os discos bem avaliados. */
export async function faixasAmadas(userId: string, now = new Date()): Promise<FaixaAmada[]> {
  const [favoritas, reviews] = await Promise.all([
    prisma.classicFavorita.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 60, select: { albumKey: true, faixa: true, nome: true, createdAt: true } }),
    prisma.classicReview.findMany({ where: { userId, rating: { gte: 4 } }, orderBy: { createdAt: "desc" }, take: 20, select: { albumKey: true, createdAt: true } }),
  ]);
  const chaves = [...new Set([...favoritas, ...reviews].map((row) => row.albumKey))];
  if (!chaves.length) return [];
  const rows = await prisma.classicDay.findMany({ where: { userId, albumKey: { in: chaves }, NOT: { edition: { equals: Prisma.DbNull } } }, orderBy: { dayKey: "asc" }, select: { albumKey: true, edition: true } });
  const edicoes = new Map(rows.map((row) => [row.albumKey, edicaoDe(row.edition)]));
  // numa coletânea, quem toca é o artista da faixa: "Vários Artistas" não leva a lugar nenhum
  const artista = (albumKey: string, faixa: number) => edicoes.get(albumKey)?.tracks[faixa]?.artist ?? classicByKey(albumKey)?.artist ?? null;
  const comFavorita = new Set(favoritas.map((row) => row.albumKey));
  const dia = Math.floor(now.getTime() / 86_400_000);
  const todas = [
    ...favoritas.map((row) => ({ at: row.createdAt, artistName: artista(row.albumKey, row.faixa), trackName: row.nome, region: "classic_favorite" as const })),
    ...reviews.filter((row) => !comFavorita.has(row.albumKey)).flatMap((row) => {
      const tracks = edicoes.get(row.albumKey)?.tracks ?? [], faixa = tracks.length ? dia % tracks.length : -1;
      return faixa < 0 ? [] : [{ at: row.createdAt, artistName: artista(row.albumKey, faixa), trackName: tracks[faixa].name, region: "classic_album" as const }];
    }),
  ].sort((a, b) => b.at.getTime() - a.at.getTime());
  return todas.flatMap(({ artistName, trackName, region }) => (artistName ? [{ artistName, trackName, region }] : []));
}

/** O que o leitor deixou no Clássico sobre um artista, disco a disco. */
export interface DiscoNoClassico { title: string; saiuEm: string; nota: number | null; favoritas: string[] }

/** O nome inteiro ou um dos nomes de uma parceria: "Queen" não é "Queens of the Stone Age". */
const nomesDe = (artist: string) => new Set([artist, ...artist.split(/\s*(?:&|,|\band\b|\be\b|\bfeat\.?)\s*/i)].map(recordingText).filter(Boolean));

/** Os discos do Clássico de cada um destes artistas que já saíram: a nota e as favoritas. O texto da crítica fica na estante. */
export async function discosDosArtistas(userId: string, nomes: string[], now = new Date()): Promise<Map<string, DiscoNoClassico[]>> {
  if (!nomes.length) return new Map();
  const [rows, reviews, favoritas] = await Promise.all([
    prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }], select: { dayKey: true, timezone: true, albumKey: true } }),
    prisma.classicReview.findMany({ where: { userId, createdAt: { lte: now } }, select: { albumKey: true, rating: true } }),
    prisma.classicFavorita.findMany({ where: { userId, createdAt: { lte: now } }, orderBy: { faixa: "asc" }, select: { albumKey: true, nome: true } }),
  ]);
  const saiu = new Map(rows.filter((row) => windowOf(row.dayKey, row.timezone).start <= now).map((row) => [row.albumKey, row.dayKey]));
  const achados = new Map<string, DiscoNoClassico[]>();
  for (const [albumKey, saiuEm] of saiu) {
    const album = classicByKey(albumKey);
    if (!album) continue;
    const disco: DiscoNoClassico = { title: album.title, saiuEm, nota: reviews.find((row) => row.albumKey === albumKey)?.rating ?? null,
      favoritas: favoritas.filter((row) => row.albumKey === albumKey).map((row) => row.nome) };
    const donos = nomesDe(album.artist);
    for (const nome of nomes) if (donos.has(recordingText(nome))) achados.set(nome, [...(achados.get(nome) ?? []), disco]);
  }
  return achados;
}
