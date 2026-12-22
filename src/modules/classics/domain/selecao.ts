/*
 * Qual disco sai em cada dia: a fila de cada caderno, a repescagem, o sorteio,
 * a sequência de dias e o corte das faixas-bônus. Tudo puro, sem banco.
 */
import { CLASSICS, classicByKey, type AlbumGenre, type ClassicAlbum, type ClassicGenre } from "./catalog";
import { daysBetween, diaDaSemana, shiftDay } from "./calendar";
import { fioCorrendo, fiosDoLeitor } from "./fios";
import { discoDaSemana } from "./semana";
import type { ClassicTrack, Listen } from "./progress";

/** Quantos dias um disco que ficou na banca espera pra ganhar a segunda chance. */
export const REPESCAGEM_DIAS = 7;

/** O caderno pedido, se o leitor topa ele; senão a mistura, que sorteia entre os que ele topa. */
export function noCaderno(genre: ClassicGenre, cadernos: readonly AlbumGenre[]): ClassicGenre {
  return genre === "mistura" || !cadernos.length || cadernos.includes(genre) ? genre : "mistura";
}

/** Os discos de um caderno; na mistura, de todos os cadernos que o leitor topa (sem escolha, todos). */
function poolDe(genre: ClassicGenre, cadernos: readonly AlbumGenre[] = []): ClassicAlbum[] {
  const caderno = noCaderno(genre, cadernos);
  return CLASSICS.filter((album) => (caderno === "mistura" ? !cadernos.length || cadernos.includes(album.genre) : album.genre === caderno));
}

/** Um dia da história do leitor: o disco e, se o dia já fechou, quantas faixas foram ouvidas. */
export interface PickHistory { albumKey: string; dayKey: string; heard?: number | null }

/**
 * Os discos que ficaram na banca e merecem voltar: saíram uma vez só, ninguém
 * ouviu uma faixa sequer, e já faz uma semana. Uma chance só: se ficar na
 * banca de novo, vai pro fim da estante como qualquer outro.
 */
export function repescagens(history: PickHistory[], todayKey: string): string[] {
  const byAlbum = new Map<string, PickHistory[]>();
  for (const row of history) byAlbum.set(row.albumKey, [...(byAlbum.get(row.albumKey) ?? []), row]);
  return [...byAlbum].filter(([, rows]) => rows.length === 1 && rows[0].heard === 0 && daysBetween(rows[0].dayKey, todayKey) >= REPESCAGEM_DIAS)
    .sort(([, x], [, y]) => x[0].dayKey.localeCompare(y[0].dayKey)).map(([key]) => key);
}

/** Um disco saiu na semana antes deste domingo? Então o domingo é da fita, sem disco novo. Quem chega ou volta num domingo ganha disco. */
export function domingoDaFita(history: Array<{ dayKey: string }>, dayKey: string): boolean {
  return diaDaSemana(dayKey) === 0 && history.some((row) => row.dayKey < dayKey && daysBetween(row.dayKey, dayKey) < 7);
}

/**
 * O próximo disco do caderno. Primeiro o fio da semana, quando é a vez dele;
 * depois a repescagem, o disco que ficou na banca há uma semana; depois um que
 * ainda não saiu: no caderno pedido, o primeiro da estante; na mistura, o que
 * cabe melhor no dia (ver semana.ts), sem repetir o caderno da véspera.
 * Acabou a estante, volta o mais antigo.
 */
export function pickAlbum(genre: ClassicGenre, history: PickHistory[], previousGenre: string | null, todayKey: string, cadernos: readonly AlbumGenre[] = []): ClassicAlbum {
  const pool = poolDe(genre, cadernos);
  genre = noCaderno(genre, cadernos);
  const lastUsed = new Map<string, string>();
  for (const row of history) if ((lastUsed.get(row.albumKey) ?? "") < row.dayKey) lastUsed.set(row.albumKey, row.dayKey);
  const fresh = pool.filter((album) => !lastUsed.has(album.key));
  const segunda = repescagens(history, todayKey).map(classicByKey).filter((album): album is ClassicAlbum => !!album && pool.includes(album));
  const deOutro = (albums: ClassicAlbum[]) => (genre === "mistura" ? albums.find((album) => album.genre !== previousGenre) : albums[0]);
  if (!fresh.length) {
    const antigos = [...segunda, ...[...pool].sort((x, y) => (lastUsed.get(x.key) ?? "").localeCompare(lastUsed.get(y.key) ?? ""))];
    return deOutro(antigos) ?? antigos[0];
  }
  const fios = fiosDoLeitor(cadernos);
  if (genre !== "mistura") {
    // o leitor mandou no caderno: o fio só entra se tiver disco dele; os fios que ainda não saíram ficam guardados
    const doFio = fioCorrendo(fios, lastUsed, todayKey)?.faltam.map(classicByKey).find((album) => album?.genre === genre);
    const guardados = new Set(fios.flatMap((fio) => fio.discos));
    return doFio ?? segunda[0] ?? fresh.find((album) => !guardados.has(album.key)) ?? fresh[0];
  }
  return discoDaSemana({ fresh, pool, fios, lastUsed, history, todayKey, previousGenre, repescado: deOutro(segunda) ?? null });
}

/** O dia do próximo disco: amanhã, ou segunda quando amanhã é o domingo da fita. */
export function proximoDia(history: Array<{ dayKey: string }>, todayKey: string): string {
  const amanha = shiftDay(todayKey, 1);
  return domingoDaFita(history, amanha) ? shiftDay(todayKey, 2) : amanha;
}

/**
 * O disco de amanhã: o mesmo que a folha anuncia em "amanhã nas bancas" e que
 * a 2ª edição puxa pra hoje, então o leitor leva exatamente o que viu.
 */
export function proximoDisco(history: PickHistory[], nextGenre: ClassicGenre, currentGenre: string | null, todayKey: string, cadernos: readonly AlbumGenre[] = []): ClassicAlbum {
  return pickAlbum(nextGenre, history, currentGenre, proximoDia(history, todayKey), cadernos);
}

/**
 * A sequência: os dias com algum disco começado, contando a 2ª edição. Hoje
 * ainda sem nada não quebra, domingo sem ouvir também não, e um dia perdido
 * por semana é perdoado (não conta, mas não zera); o segundo zera.
 */
export function sequencia(days: Array<{ dayKey: string; heard: number }>, todayKey: string): number {
  const heardOn = new Set(days.filter((day) => day.heard > 0).map((day) => day.dayKey));
  const primeiro = [...heardOn].sort()[0];
  if (!primeiro) return 0;
  let streak = 0, perdoado: string | null = null;
  for (let cursor = heardOn.has(todayKey) ? todayKey : shiftDay(todayKey, -1); cursor >= primeiro; cursor = shiftDay(cursor, -1)) {
    if (heardOn.has(cursor)) { streak++; continue; }
    if (diaDaSemana(cursor) === 0) continue;
    if (perdoado !== null && daysBetween(cursor, perdoado) < 7) break;
    perdoado = cursor;
  }
  return streak;
}

/**
 * As audições de um dia com duas edições: a 1ª conta até a 2ª sair, e é assim
 * que o placar dela fica congelado; a 2ª conta depois da faixa que fechou a 1ª,
 * pra valer quem já começou o disco de amanhã antes de apertar o botão.
 */
export function partirAudicoes(listens: Listen[], segundaSaiu: number, primeiraFechou: number | null): { primeira: Listen[]; segunda: Listen[] } {
  const inicio = primeiraFechou ?? segundaSaiu;
  return { primeira: listens.filter((listen) => listen.at < segundaSaiu), segunda: listens.filter((listen) => listen.at > inicio) };
}

/** Um disco que ainda não saiu, ao acaso; no caderno pedido, ou em qualquer um na mistura. */
export function sortear(genre: ClassicGenre, used: Set<string>, random: () => number = Math.random, cadernos: readonly AlbumGenre[] = []): ClassicAlbum | null {
  const pool = poolDe(genre, cadernos).filter((album) => !used.has(album.key));
  return pool.length ? pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] : null;
}

const BONUS = /\b(bonus|demo|live|ao vivo|remix|mix|version|versão|edit|instrumental|acoustic|ac[uú]stic[oa]|outtake|take \d|rehearsal|session|mono|alternate)\b/i;

/**
 * O disco como saiu: só o disco 1 das edições de luxo e sem as faixas-bônus
 * penduradas no fim. Faixa do meio nunca sai (uma edição que divide uma
 * faixa em duas ainda tem o disco inteiro).
 */
export function originalTracks(tracks: Array<{ trackName: string; disc: number; durationMs: number | null }>, expected: number, reissue = false, discs = 1): ClassicTrack[] {
  let kept = tracks.filter((track) => track.disc <= discs);
  if (!kept.length) kept = tracks;
  while (kept.length > expected && BONUS.test(kept[kept.length - 1].trackName.replace(/^[^([-]*/, ""))) kept = kept.slice(0, -1);
  // numa reedição ("Deluxe", "Expanded") o que passa do original é extra; no título original, só um exagero é
  if (kept.length > (reissue ? expected : expected + 2)) kept = kept.slice(0, expected);
  return kept.map((track) => ({ name: track.trackName, durationSec: Math.round((track.durationMs ?? 240_000) / 1000) }));
}
