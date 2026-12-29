/*
 * Qual disco sai em cada dia: a fila dos cadernos, a repescagem, o sorteio,
 * a semana de escuta e o corte das faixas-bônus. Tudo puro, sem banco.
 */
import { CLASSICS, CLASSIC_GENRES, classicByKey, type AlbumGenre, type ClassicAlbum, type ClassicGenre } from "./catalog";
import { daysBetween } from "./calendar";
import { ORDEM_DO_GUIA } from "./guia";
import { temPonte } from "./pontes";
import { artistMatches, type ClassicTrack, type Listen } from "./progress";

/** Quantos dias um disco que ficou na banca espera pra ganhar a segunda chance. */
export const REPESCAGEM_DIAS = 7;
/** Quantos dias o disco trocado por "outro disco" descansa antes de poder sair. */
export const DESCANSO_DIAS = 30;
/** Quantas edições separam dois discos do mesmo artista (um por dia, são 18 dias). */
export const RESPIRO_ARTISTA = 18;
/** O respiro que a fila procura dar a quem tem discografia grande, quando sobra espaço. */
const RESPIRO_DISCOGRAFIA = 35;
/** O empurrão de um disco que as matérias ligam a um dos últimos: vale umas duas posições na fila do caderno. */
const BONUS_PONTE = 3;
/** Quantas edições pra trás ainda puxam o fio. */
const PONTE_EDICOES = 12;
/** Quantas edições separam dois discos longos. */
const RESPIRO_LONGO = 3;

/** O caderno pedido, se o leitor topa ele; senão a mistura, que sorteia entre os que ele topa. */
export function noCaderno(genre: ClassicGenre, cadernos: readonly AlbumGenre[]): ClassicGenre {
  return genre === "mistura" || !cadernos.length || cadernos.includes(genre) ? genre : "mistura";
}

/** Os discos de um caderno; na mistura, de todos os cadernos que o leitor topa (sem escolha, todos). */
function poolDe(genre: ClassicGenre, cadernos: readonly AlbumGenre[] = []): ClassicAlbum[] {
  const caderno = noCaderno(genre, cadernos);
  return CLASSICS.filter((album) => (caderno === "mistura" ? !cadernos.length || cadernos.includes(album.genre) : album.genre === caderno));
}

/** Um disco longo pede um dia folgado: duplo, ou com faixa demais pra um simples. O catálogo não tem minutos. */
export const discoLongo = (album: ClassicAlbum) => (album.discs ?? 1) > 1 || album.tracks >= 19;

/** Uma edição da história do leitor, da mais antiga pra mais nova: o disco, quantas faixas foram ouvidas se o dia já fechou, o disco que ele trocou por este, e se ele devolveu o disco pra fila. */
export interface PickHistory { albumKey: string; dayKey: string; heard?: number | null; pulado?: string | null; devolvido?: boolean; /** O leitor ouviu alguma faixa dele depois do dia. */ voltou?: boolean }

/** Os discos trocados por "outro disco" há menos de um mês: ainda não voltam. */
function descansando(history: PickHistory[], todayKey: string): Set<string> {
  return new Set(history.flatMap((row) => (row.pulado && daysBetween(row.dayKey, todayKey) < DESCANSO_DIAS ? [row.pulado] : [])));
}

/**
 * Os discos que ficaram na banca e merecem voltar: saíram uma vez só, ninguém
 * ouviu uma faixa sequer, no dia nem depois, e já faz uma semana. Uma chance só: se ficar na
 * banca de novo, vai pro fim da estante como qualquer outro. O disco que o
 * leitor devolveu, porque ouviu distraído, espera a mesma semana.
 */
export function repescagens(history: PickHistory[], todayKey: string): string[] {
  const byAlbum = new Map<string, PickHistory[]>();
  for (const row of history) byAlbum.set(row.albumKey, [...(byAlbum.get(row.albumKey) ?? []), row]);
  const parados = descansando(history, todayKey);
  return [...byAlbum].map(([key, rows]) => ({ key, ultima: rows[rows.length - 1], voltaria: Boolean(rows[rows.length - 1].devolvido) || (rows.length === 1 && rows[0].heard === 0 && !rows[0].voltou) }))
    .filter(({ key, ultima, voltaria }) => voltaria && !parados.has(key) && daysBetween(ultima.dayKey, todayKey) >= REPESCAGEM_DIAS)
    .sort((x, y) => x.ultima.dayKey.localeCompare(y.ultima.dayKey)).map(({ key }) => key);
}

/**
 * O quanto um disco atrapalha a vizinhança, das travas mais fortes pras mais
 * fracas: artista que acabou de sair, caderno da véspera, dois longos
 * colados. Zero é livre. As travas cedem em vez de travar: se nenhum disco
 * passa em todas, sai o que fere a menos importante.
 */
function vizinhanca(album: ClassicAlbum, antes: readonly ClassicAlbum[], generoAntes: string | null): number {
  const distancia = (igual: (outro: ClassicAlbum) => boolean) => { const i = antes.findLastIndex(igual); return i < 0 ? Infinity : antes.length - i; };
  return (distancia((outro) => outro.artist === album.artist && outro.key !== album.key) < RESPIRO_ARTISTA ? 8 : 0)
    + (generoAntes === album.genre ? 4 : 0)
    + (discoLongo(album) && distancia(discoLongo) < RESPIRO_LONGO ? 2 : 0);
}

/**
 * O próximo disco. Primeiro a repescagem, o disco que ficou na banca há uma
 * semana. Depois a fila proporcional: a primeira volta segue a ordem do guia,
 * e daí em diante sai o caderno mais atrasado em relação ao tamanho dele, pra
 * todos chegarem juntos ao fim. Dentro do caderno vale a ordem da estante,
 * com uma folga que cresce depois dos primeiros discos e um empurrão leve pra
 * quem conversa com um dos últimos. Acabou a estante, volta o mais antigo.
 *
 * Só olha a história, sem sorte: a mesma história dá sempre o mesmo disco.
 */
export function pickAlbum(genre: ClassicGenre, history: PickHistory[], previousGenre: string | null, todayKey?: string, cadernos: readonly AlbumGenre[] = []): ClassicAlbum {
  const pool = poolDe(genre, cadernos);
  const antes = history.map((row) => classicByKey(row.albumKey)).filter((album): album is ClassicAlbum => !!album);
  // num caderno só, repetir o caderno da véspera é o pedido
  const vespera = new Set(pool.map((album) => album.genre)).size > 1 ? previousGenre : null;

  const repescado = todayKey ? repescagens(history, todayKey).map(classicByKey).find((album) => album && pool.includes(album) && vizinhanca(album, antes, vespera) === 0) : null;
  if (repescado) return repescado;

  const sairam = new Set(history.map((row) => row.albumKey));
  const ineditos = pool.filter((album) => !sairam.has(album.key));
  if (!ineditos.length) return maisAntigo(pool, history, vespera);
  const parados = todayKey ? descansando(history, todayKey) : new Set<string>();
  const descansados = ineditos.filter((album) => !parados.has(album.key));
  const livres = descansados.length ? descansados : ineditos;

  const abertura = ORDEM_DO_GUIA.find((caderno) => pool.some((album) => album.genre === caderno) && !antes.some((album) => album.genre === caderno));
  const jaSairam = pool.length - ineditos.length;
  const porArtista = (lista: ClassicAlbum[]) => { const conta = new Map<string, number>(); for (const album of lista) conta.set(album.artist, (conta.get(album.artist) ?? 0) + 1); return conta; };
  const naEstante = porArtista(pool), faltam = porArtista(ineditos);
  // o prazo de um artista: perto de 1, os discos que faltam só cabem no resto da fila se começarem a sair agora
  const aperto = (album: ClassicAlbum) => { const restam = faltam.get(album.artist) ?? 0; return restam < 2 ? 0 : (restam * RESPIRO_ARTISTA * 1.35) / ineditos.length; };
  const cedo = (album: ClassicAlbum) => {
    const i = antes.findLastIndex((outro) => outro.artist === album.artist);
    return i >= 0 && antes.length - i < Math.min(RESPIRO_DISCOGRAFIA, Math.floor((pool.length / naEstante.get(album.artist)!) * 0.6));
  };

  const recentes = [...new Set(antes.slice(-PONTE_EDICOES).map((album) => album.key))];

  let melhor: { album: ClassicAlbum; fere: number; pontos: number } | null = null;
  for (const caderno of ORDEM_DO_GUIA) {
    const todos = pool.filter((album) => album.genre === caderno);
    const fila = livres.filter((album) => album.genre === caderno);
    if (!fila.length) continue;
    const saiu = todos.filter((album) => sairam.has(album.key)).length;
    const atraso = (todos.length * (jaSairam + 1)) / pool.length - saiu;
    // os primeiros discos do caderno saem na ordem; depois a fila pode adiantar um pouco pra respeitar os respiros
    const folga = saiu < 3 ? 1 : saiu < 6 ? 3 : 8;
    const vistos = new Set<string>();
    fila.forEach((album, i) => {
      // de cada artista, só o próximo: a discografia sai na ordem dela
      if (vistos.has(album.artist)) return;
      vistos.add(album.artist);
      // os três que abrem o caderno não cedem a vez pra discografia de ninguém
      const prazo = aperto(album), urgente = saiu >= 3 && prazo >= 0.8;
      const fere = vizinhanca(album, antes, vespera) + (cedo(album) && !urgente ? 1 : 0);
      const pontos = atraso * 10 - i * (i < folga ? 0.35 : 1.6) + (caderno === abertura ? 100 : 0) + (urgente ? 40 * prazo : 0)
        + (saiu >= 3 && recentes.some((key) => temPonte(key, album.key)) ? BONUS_PONTE : 0);
      if (!melhor || fere < melhor.fere || (fere === melhor.fere && (pontos > melhor.pontos || (pontos === melhor.pontos && album.key < melhor.album.key)))) melhor = { album, fere, pontos };
    });
  }
  return melhor!.album;
}

/** Com a estante toda ouvida, o que saiu há mais tempo, sem repetir o caderno da véspera. */
function maisAntigo(pool: ClassicAlbum[], history: PickHistory[], vespera: string | null): ClassicAlbum {
  const ultima = new Map<string, string>();
  for (const row of history) if ((ultima.get(row.albumKey) ?? "") < row.dayKey) ultima.set(row.albumKey, row.dayKey);
  const fila = [...pool].sort((x, y) => (ultima.get(x.key) ?? "").localeCompare(ultima.get(y.key) ?? ""));
  return fila.find((album) => album.genre !== vespera) ?? fila[0];
}

/**
 * O disco de amanhã: o que a folha anuncia em "amanhã nas bancas". Quem chama
 * guarda o resultado na edição de hoje (`anunciado`), e é o guardado que sai
 * amanhã ou na 2ª edição: o leitor leva exatamente o que viu.
 */
export function proximoDisco(history: PickHistory[], nextGenre: ClassicGenre, currentGenre: string | null, todayKey: string, cadernos: readonly AlbumGenre[] = []): ClassicAlbum {
  return pickAlbum(nextGenre, history, currentGenre, shiftDay(todayKey, 1), cadernos);
}

/**
 * O disco de amanhã pela regra antiga (uma volta igual por todos os cadernos).
 * Só serve pra edição que saiu antes de o anúncio ser guardado: a folha já
 * tinha prometido esse disco, e é ele que sai. Pode ser apagada quando
 * nenhuma conta tiver a última edição sem `anunciado`.
 */
export function proximoDiscoAntigo(history: PickHistory[], nextGenre: ClassicGenre, currentGenre: string | null, todayKey: string, cadernos: readonly AlbumGenre[] = []): ClassicAlbum {
  const genre = noCaderno(nextGenre, cadernos), pool = poolDe(genre, cadernos);
  const filas = CLASSIC_GENRES.map((caderno) => pool.filter((album) => album.genre === caderno));
  const rodadas = Array.from({ length: Math.max(...filas.map((fila) => fila.length)) }, (_, volta) => filas.flatMap((fila) => fila[volta] ?? [])).flat();
  const sairam = new Set(history.map((row) => row.albumKey));
  const ineditos = rodadas.filter((album) => !sairam.has(album.key));
  const segunda = repescagens(history, shiftDay(todayKey, 1)).map(classicByKey).filter((album): album is ClassicAlbum => !!album && pool.includes(album));
  const candidatos = [...segunda, ...ineditos];
  if (!candidatos.length) return maisAntigo(pool, history, genre === "mistura" ? currentGenre : null);
  return (genre === "mistura" && candidatos.find((album) => album.genre !== currentGenre)) || candidatos[0];
}

/** Quantos discos inteiros fazem uma semana boa: quatro em sete dias deixam três de folga. */
const META_DA_SEMANA = 4;
/** A semana de escuta: os discos que fecharam nela, a meta, e quantas semanas boas seguidas vêm até aqui. */
export interface Semana { inteiros: number; meta: number; boas: number }
/** A segunda-feira da semana de um dia. */
const segundaDe = (dayKey: string) => shiftDay(dayKey, -((new Date(`${dayKey}T12:00:00Z`).getUTCDay() + 6) % 7));

/**
 * A semana, de segunda a domingo, contada pelos dias em que os discos
 * fecharam. A que ainda corre só soma: nunca aparece como quebrada, e entra
 * na conta das boas assim que chega na meta.
 */
export function semanaDe(fechados: string[], todayKey: string): Semana {
  const porSemana = new Map<string, number>();
  for (const dia of fechados) porSemana.set(segundaDe(dia), (porSemana.get(segundaDe(dia)) ?? 0) + 1);
  const atual = segundaDe(todayKey), boa = (segunda: string) => (porSemana.get(segunda) ?? 0) >= META_DA_SEMANA;
  let boas = 0, cursor = boa(atual) ? atual : shiftDay(atual, -7);
  while (boa(cursor)) { boas++; cursor = shiftDay(cursor, -7); }
  return { inteiros: porSemana.get(atual) ?? 0, meta: META_DA_SEMANA, boas };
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

/**
 * Outro disco pra hoje: um que ainda não saiu, ao acaso, no caderno pedido ou
 * em qualquer um na mistura. Nunca o de hoje, o anunciado pra amanhã nem um
 * que está descansando; e, podendo, sem bater com os vizinhos dos dois lados.
 * `history` vem sem a edição que está sendo trocada.
 */
export function sortear(genre: ClassicGenre, history: PickHistory[], { hoje, todayKey, amanha = null, cadernos = [], random = Math.random }: {
  /** O disco que está sendo trocado. */
  hoje?: string; todayKey: string; amanha?: ClassicAlbum | null; cadernos?: readonly AlbumGenre[]; random?: () => number;
}): ClassicAlbum | null {
  const fora = new Set([...history.map((row) => row.albumKey), ...descansando(history, todayKey), ...(hoje ? [hoje] : []), ...(amanha ? [amanha.key] : [])]);
  const pool = poolDe(genre, cadernos), antes = history.map((row) => classicByKey(row.albumKey)).filter((album): album is ClassicAlbum => !!album);
  const variado = new Set(pool.map((album) => album.genre)).size > 1;
  const fere = (album: ClassicAlbum) => vizinhanca(album, antes, variado ? antes.at(-1)?.genre ?? null : null)
    + (amanha ? vizinhanca(amanha, [album], variado ? album.genre : null) : 0);
  const candidatos = pool.filter((album) => !fora.has(album.key)).map((album) => ({ album, fere: fere(album) }));
  if (!candidatos.length) return null;
  const minimo = Math.min(...candidatos.map((item) => item.fere)), livres = candidatos.filter((item) => item.fere === minimo);
  return livres[Math.min(livres.length - 1, Math.floor(random() * livres.length))].album;
}

const BONUS = /\b(bonus|demo|live|ao vivo|remix|mix|version|versão|edit|instrumental|acoustic|ac[uú]stic[oa]|outtake|take \d|rehearsal|session|mono|alternate)\b/i;

/**
 * O disco como saiu: só o disco 1 das edições de luxo e sem as faixas-bônus
 * penduradas no fim. Faixa do meio nunca sai (uma edição que divide uma
 * faixa em duas ainda tem o disco inteiro). Com os `artists` do disco, a
 * faixa de outro artista leva o nome dele.
 */
export function originalTracks(tracks: Array<{ trackName: string; artistName?: string; disc: number; durationMs: number | null }>, expected: number, reissue = false, discs = 1, artists: string[] = []): ClassicTrack[] {
  let kept = tracks.filter((track) => track.disc <= discs);
  if (!kept.length) kept = tracks;
  while (kept.length > expected && BONUS.test(kept[kept.length - 1].trackName.replace(/^[^([-]*/, ""))) kept = kept.slice(0, -1);
  // numa reedição ("Deluxe", "Expanded") o que passa do original é extra; no título original, só um exagero é
  if (kept.length > (reissue ? expected : expected + 2)) kept = kept.slice(0, expected);
  return kept.map((track) => ({ name: track.trackName, durationSec: Math.round((track.durationMs ?? 240_000) / 1000),
    ...(artists.length && track.artistName && !artistMatches(artists, track.artistName) ? { artist: track.artistName } : {}) }));
}

export function shiftDay(dayKey: string, delta: number) {
  return new Date(Date.parse(`${dayKey}T12:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}
