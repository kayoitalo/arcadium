/*
 * Qual disco sai em cada dia: a fila de cada caderno, a repescagem, o sorteio,
 * a sequência de dias e o corte das faixas-bônus. Tudo puro, sem banco.
 */
import { CLASSICS, classicByKey, type AlbumGenre, type ClassicAlbum, type ClassicGenre } from "./catalog";
import { daysBetween } from "./calendar";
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

/**
 * O próximo disco do caderno. Primeiro a repescagem, o disco que ficou na
 * banca há uma semana; depois o primeiro que ainda não saiu. Na mistura, sem
 * repetir o caderno da véspera. Acabou a estante, volta o mais antigo.
 */
export function pickAlbum(genre: ClassicGenre, history: PickHistory[], previousGenre: string | null, todayKey?: string, cadernos: readonly AlbumGenre[] = []): ClassicAlbum {
  const pool = poolDe(genre, cadernos);
  genre = noCaderno(genre, cadernos);
  const lastUsed = new Map<string, string>();
  for (const row of history) if ((lastUsed.get(row.albumKey) ?? "") < row.dayKey) lastUsed.set(row.albumKey, row.dayKey);
  const fresh = pool.filter((album) => !lastUsed.has(album.key));
  const segunda = todayKey ? repescagens(history, todayKey).map(classicByKey).filter((album): album is ClassicAlbum => !!album && pool.includes(album)) : [];
  const rest = fresh.length ? fresh : [...pool].sort((x, y) => (lastUsed.get(x.key) ?? "").localeCompare(lastUsed.get(y.key) ?? ""));
  const candidates = [...segunda, ...rest];
  return (genre === "mistura" && candidates.find((album) => album.genre !== previousGenre)) || candidates[0];
}

/**
 * O disco de amanhã: o mesmo que a folha anuncia em "amanhã nas bancas" e que
 * a 2ª edição puxa pra hoje, então o leitor leva exatamente o que viu.
 */
export function proximoDisco(history: PickHistory[], nextGenre: ClassicGenre, currentGenre: string | null, todayKey: string, cadernos: readonly AlbumGenre[] = []): ClassicAlbum {
  return pickAlbum(nextGenre, history, currentGenre, shiftDay(todayKey, 1), cadernos);
}

/** A sequência: dias seguidos com algum disco começado, contando a 2ª edição; hoje ainda sem nada não quebra. */
export function sequencia(days: Array<{ dayKey: string; heard: number }>, todayKey: string): number {
  const heardOn = new Set(days.filter((day) => day.heard > 0).map((day) => day.dayKey));
  let streak = 0, cursor = heardOn.has(todayKey) ? todayKey : shiftDay(todayKey, -1);
  while (heardOn.has(cursor)) { streak++; cursor = shiftDay(cursor, -1); }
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

export function shiftDay(dayKey: string, delta: number) {
  return new Date(Date.parse(`${dayKey}T12:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}
