/*
 * A semana do Clássico na mistura: qual disco cabe em cada dia. De segunda a
 * sexta corre o fio (ver fios.ts), misturado com discos soltos; sábado é leve
 * e solto; domingo não tem disco novo. Tudo puro e sem sorteio: a folha
 * anuncia o de amanhã e o de amanhã é esse mesmo.
 */
import type { AlbumGenre, ClassicAlbum } from "./catalog";
import { classicByKey } from "./catalog";
import { daysBetween, diaDaSemana, segundaDa } from "./calendar";
import { fioCorrendo, type FioDoLeitor } from "./fios";

/** Quantos minutos dura uma faixa, em média, em cada caderno: a conta antes de a edição chegar do catálogo. */
const MIN_POR_FAIXA: Record<AlbumGenre, number> = { rock: 4.1, metal: 5, pop: 4.1, rap: 3.7, eletronica: 5.5, brasil: 3.7, jazz: 8, soul: 4.3, mundo: 4.6, folk: 4.4 };
export const minutosEstimados = (album: ClassicAlbum) => Math.max(28, Math.min(110, album.tracks * MIN_POR_FAIXA[album.genre]));

/** Discos de volume alto ou clima pesado, além de todo o caderno de metal: nunca dois seguidos. */
const PESADOS = new Set("ratm nation-of-millions never-mind-the-bollocks dirt raimundos cabeca-dinossauro in-the-flat-field pornography floodland yeezus fat-of-the-land cross bangarang scary-monsters whole-lotta-red welcome-to-oblock finally-rich its-dark versos-sangrentos the-infamous".split(" "));
/** Discos que pedem paciência: nunca dois seguidos, no máximo dois por semana, nunca no sábado. */
const DIFICEIS = new Set("black-saint shape-of-jazz out-to-lunch karma bitches-brew in-a-silent-way journey-satchidananda love-supreme loveless kid-a long-season selected-ambient music-for-airports estudando-o-samba astral-weeks pornography whole-lotta-red inri velvet-nico madvillainy untrue rdj-album fetch-the-bolt-cutters loki yeezus timeless".split(" "));
export const pesado = (album: ClassicAlbum) => album.genre === "metal" || PESADOS.has(album.key);
export const dificil = (album: ClassicAlbum) => DIFICEIS.has(album.key);

/** O mesmo artista só volta depois de três semanas, quando dá. */
const ARTISTA_DIAS = 21;
/** O sábado prefere até aqui; a semana inteira, até o outro. */
const SABADO_MIN = 45, SEMANA_MIN = 330;

export interface Contexto {
  /** Os que ainda não saíram, na ordem da estante; e todos os do leitor. */
  fresh: ClassicAlbum[]; pool: ClassicAlbum[];
  fios: readonly FioDoLeitor[];
  lastUsed: ReadonlyMap<string, string>;
  history: ReadonlyArray<{ albumKey: string; dayKey: string }>;
  todayKey: string; previousGenre: string | null;
  /** O disco que ficou na banca e ganhou a segunda chance. */
  repescado: ClassicAlbum | null;
}

/** O disco da mistura pra este dia. Precisa de pelo menos um que ainda não saiu. */
export function discoDaSemana(ctx: Contexto): ClassicAlbum {
  const { fresh, pool, fios, lastUsed, history, todayKey, previousGenre, repescado } = ctx;
  const util = diaDaSemana(todayKey) >= 1 && diaDaSemana(todayKey) <= 5;
  // quantos dias úteis ainda cabem na semana, contando este
  const restamDias = 6 - diaDaSemana(todayKey);
  const vespera = classicByKey([...history].sort((x, y) => x.dayKey.localeCompare(y.dayKey)).at(-1)?.albumKey ?? "");
  const correndo = fioCorrendo(fios, lastUsed, todayKey);

  if (util && correndo) {
    const proximo = classicByKey(correndo.faltam[0]);
    const aperta = correndo.faltam.length >= restamDias;
    const emendaria = !!vespera && (correndo.fio.discos.includes(vespera.key) || vespera.genre === proximo?.genre);
    if (proximo && (aperta || !emendaria)) return proximo;
  }
  if (repescado) return repescado;

  const ordem = new Map(pool.map((album, i) => [album.key, i / pool.length]));
  const faltaDo = quantoFalta(pool, lastUsed);
  const artista = ultimoDoArtista(lastUsed);
  const folga = (album: ClassicAlbum) => daysBetween(artista.get(album.artist) ?? "2000-01-01", todayKey) >= ARTISTA_DIAS;

  // a semana em que um fio já fechou não abre outro
  const segundaFeira = segundaDa(todayKey);
  const daSemana = [...lastUsed].filter(([, dia]) => dia >= segundaFeira && dia < todayKey).map(([key]) => key);
  const jaTeve = fios.some((fio) => fio.discos.some((key) => daSemana.includes(key)));
  const inteiros = fios.filter((fio) => fio.discos.every((key) => !lastUsed.has(key)));
  if (util && !correndo && !jaTeve && abreHoje(inteiros.length, fresh.length, segundaFeira, restamDias === 5)) {
    const cabem = inteiros.flatMap((fio) => {
      const discos = fio.discos.map(classicByKey).filter((album): album is ClassicAlbum => !!album);
      // dois discos pedem três dias (um solto no meio); três ou quatro, um a mais que eles
      const precisa = discos.length === 2 ? 3 : Math.min(5, discos.length + 1);
      if (restamDias < precisa || discos[0].genre === previousGenre || !discos.every(folga) || choca(vespera, discos[0])) return [];
      const media = (nota: (album: ClassicAlbum) => number) => discos.reduce((soma, album) => soma + nota(album), 0) / discos.length;
      return [{ disco: discos[0], nota: media((album) => ordem.get(album.key) ?? 1) - media((album) => faltaDo(album.genre)) }];
    });
    const fio = menor(cabem);
    if (fio) return fio;
  }

  // os discos de fio ficam guardados pro fio, menos os de um fio que já perdeu disco noutro dia
  const guardados = new Set([...inteiros.flatMap((fio) => fio.discos), ...(correndo?.faltam ?? [])]);
  const soltos = fresh.filter((album) => !guardados.has(album.key));
  const semana = daSemana.map(classicByKey).filter((album): album is ClassicAlbum => !!album);
  const jaForam = semana.reduce((soma, album) => soma + minutosEstimados(album), 0);
  const candidatos = soltos.length ? soltos : fresh;
  return menor(candidatos.map((album) => {
    const minutos = minutosEstimados(album);
    let nota = (ordem.get(album.key) ?? 1) * 0.6 - 3 * faltaDo(album.genre);
    if (album.genre === previousGenre) nota += 6;
    if (!folga(album) || choca(vespera, album)) nota += 3;
    if (dificil(album) && semana.some(dificil)) nota += 3;
    if (pesado(album) && semana.filter(pesado).length >= 2) nota += 2;
    if (jaForam + minutos > SEMANA_MIN) nota += 0.5;
    if (!util) nota += (minutos > SABADO_MIN ? 1.2 : 0) + (dificil(album) ? 3 : 0) + (pesado(album) ? 0.6 : 0);
    if (foraDaVez(album, pool, lastUsed)) nota += 2;
    return { disco: album, nota };
  })) ?? candidatos[0];
}

const menor = (notas: Array<{ disco: ClassicAlbum; nota: number }>): ClassicAlbum | null =>
  notas.reduce<{ disco: ClassicAlbum; nota: number } | null>((melhor, item) => (!melhor || item.nota < melhor.nota ? item : melhor), null)?.disco ?? null;

/** Dois pesados ou dois difíceis em seguida cansam. */
const choca = (antes: ClassicAlbum | null, depois: ClassicAlbum) => !!antes && ((pesado(antes) && pesado(depois)) || (dificil(antes) && dificil(depois)));

/** Quanto cada caderno está atrasado em relação ao resto da estante: positivo é que falta mais dele do que devia. */
function quantoFalta(pool: ClassicAlbum[], lastUsed: ReadonlyMap<string, string>) {
  const total = new Map<string, number>(), faltam = new Map<string, number>();
  for (const album of pool) {
    total.set(album.genre, (total.get(album.genre) ?? 0) + 1);
    if (!lastUsed.has(album.key)) faltam.set(album.genre, (faltam.get(album.genre) ?? 0) + 1);
  }
  const geral = [...faltam.values()].reduce((soma, n) => soma + n, 0) / Math.max(1, pool.length);
  return (genre: string) => (faltam.get(genre) ?? 0) / Math.max(1, total.get(genre) ?? 0) - geral;
}

function ultimoDoArtista(lastUsed: ReadonlyMap<string, string>) {
  const dias = new Map<string, string>();
  for (const [key, dia] of lastUsed) { const nome = classicByKey(key)?.artist; if (nome && (dias.get(nome) ?? "") < dia) dias.set(nome, dia); }
  return dias;
}

/** Discografia grande (três ou mais): depois do primeiro encontro, na ordem em que os discos foram lançados. */
function foraDaVez(album: ClassicAlbum, pool: ClassicAlbum[], lastUsed: ReadonlyMap<string, string>) {
  const dele = pool.filter((outro) => outro.artist === album.artist);
  return dele.length >= 3 && dele.some((outro) => lastUsed.has(outro.key)) && dele.some((outro) => !lastUsed.has(outro.key) && outro.year < album.year);
}

/** Os fios se espalham pela jornada: com menos fios que semanas, algumas ficam sem. E metade deles não abre na segunda: o dia não entrega quem é do fio. */
function abreHoje(fios: number, discos: number, segundaFeira: string, ehSegunda: boolean) {
  if (!fios) return false;
  const semanas = Math.max(1, discos / 6.5);
  let h = 2166136261;
  for (const c of segundaFeira) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  if (ehSegunda && h & 1) return false;
  return (h >>> 1) / 2 ** 31 < fios / semanas;
}
