import { editionlessTitle, recordingText } from "@/lib/music/recording-match";

/** Uma faixa da edição usada no dia: nome e duração em segundos, e o artista quando não é o do disco (numa coletânea, cada faixa tem o seu). */
export interface ClassicTrack { name: string; durationSec: number; artist?: string }

/** Uma audição do histórico: artista, faixa e quando começou (segundos UTC). */
export interface Listen { artist: string; track: string; at: number }

/** "pausa" só existe nos resultados guardados antes do intervalo; hoje a quebra é a ordem perdida. */
export type BreakKind = "pausa" | "ordem";

/** O que o histórico diz do disco do dia. */
export interface DayProgress {
  /** Índices ouvidos, em ordem de faixa. */
  heard: number[];
  /** O índice da última faixa nova ouvida; -1 sem nada. */
  last: number;
  /** As quebras: onde a ordem se perdeu (uma faixa fora da vez). */
  breaks: Array<{ at: number; kind: BreakKind }>;
  /** Os intervalos: a escuta parou e voltou de onde estava, na faixa seguinte. Não é quebra: a rotina pede. */
  intervalos: Array<{ at: number }>;
  /** Ainda na ordem (até aqui), com ou sem intervalo. */
  inOrder: boolean;
  complete: boolean;
  /** Do começo ao fim, na ordem, sem parar. */
  tacada: boolean;
  /** Soma das durações das faixas ouvidas. */
  heardSec: number;
  /** A última audição casada, em segundos UTC. */
  lastAt: number | null;
  /** A audição que fechou o disco (a última faixa que faltava), em segundos UTC. */
  completeAt: number | null;
}

/** Entre o começo de uma faixa e o da seguinte cabe a duração dela e mais este respiro. */
const GAP_SEC = 15 * 60;
/** Na troca de lado cabe mais: virar o disco é parte do disco, e a tacada continua valendo. */
const VIRADA_SEC = 30 * 60;
/**
 * A mesma faixa de novo, até a duração dela mais isto depois da que já contou,
 * é a mesma tocada vista outra vez (duas fontes, uma com a hora do começo e a
 * outra com a do fim), não uma volta à faixa: não conta nem quebra a tacada.
 */
const MESMA_TOCADA_SEC = 90;
/** A primeira faixa do Lado B: a metade de cima, como no encarte. */
export const ladoB = (faixas: number) => Math.ceil(faixas / 2);

/**
 * Acento, "&" no lugar de "and" ou "e", e "Pt." no lugar de "Part" são jeitos de
 * escrever, não outra música: cada fonte grafa de um.
 */
const semGrafia = (text: string) => recordingText(text.normalize("NFD").replace(/[\u0300-\u036f]/g, ""))
  .replace(/(?<=\S) (?:and|e)(?= \S)/g, "").replace(/(?<=\S )(?:pt|parte)(?= \S)/g, "part");

const titleKey = (title: string) => semGrafia(editionlessTitle(title));

/** "Paul & Linda McCartney" aceita "Paul McCartney"; "Milton Nascimento & Lô Borges" aceita "Milton Nascimento". */
export function artistMatches(expected: string[], found: string): boolean {
  const text = semGrafia(found);
  if (!text) return false;
  return expected.some((name) => {
    const whole = semGrafia(name);
    if (whole && (whole === text || whole.includes(text) || text.includes(whole))) return true;
    return name.split(/\s*(?:&|,|\band\b|\be\b|\bx\b)\s*/i).map(semGrafia).filter((piece) => piece.length >= 4)
      .some((piece) => text === piece || text.includes(piece) || piece.includes(text));
  });
}

/** O que, num subtítulo, muda a música: aí ele continua valendo pra casar. */
const CHANGES_THE_MUSIC = /(?<![\p{L}\p{N}])(live|ao vivo|demo|acoustic|ac[uú]stic[oa]|remix|mix|instrumental|edit(?!ion)|cover|vers[aã]o|version|vivo|reprise|take|outtake|mono|part|parte|pt|movement|mvt)(?![\p{L}\p{N}])/iu;
/** "(2022 Mix)", "- 2012 Mix/Master": a reedição remixada do disco. É a mesma faixa dele, ao contrário de um "Club Mix". */
const MIX_DE_REEDICAO = /(?<!\d)(?:19|20)\d{2}\s+(?:stereo\s+)?mix(?:\s*\/\s*master)?\s*[)\]]?\s*$/iu;
const SUBTITLE = /\s*(?:[([][^()[\]]*[)\]]|\s[-–—]\s+.+)\s*$/;

/**
 * O título sem o subtítulo que só dá outro nome à mesma música: a Apple
 * escreve "Evil Woman (Don't Play Your Games with Me)", o Spotify só "Evil Woman".
 */
function baseKey(title: string): string {
  const clean = editionlessTitle(title);
  const match = SUBTITLE.exec(clean);
  if (!match || (CHANGES_THE_MUSIC.test(match[0]) && !MIX_DE_REEDICAO.test(match[0]))) return titleKey(clean);
  return semGrafia(clean.slice(0, match.index)) || titleKey(clean);
}

/** A faixa do disco que esta audição tocou; -1 quando não é deste disco. */
export function trackIndex(tracks: ClassicTrack[], artists: string[], listen: { artist: string; track: string }): number {
  const doDisco = artistMatches(artists, listen.artist);
  // na Tropicália, "Baby" toca como Gal Costa, não como Vários Artistas: aí só vale a faixa que é dela
  const serve = tracks.map((track) => doDisco || (!!track.artist && artistMatches([track.artist], listen.artist)));
  if (!serve.includes(true)) return -1;
  const key = titleKey(listen.track);
  if (!key) return -1;
  const keys = tracks.map((track, index) => (serve[index] ? titleKey(track.name) : ""));
  const exact = keys.indexOf(key);
  if (exact >= 0) return exact;
  // o nome curto de um lado e o longo do outro: só quando aponta pra uma faixa só
  const base = baseKey(listen.track);
  const whole = keys.filter((other) => other === base).length === 1 ? keys.indexOf(base) : -1;
  if (whole >= 0) return whole;
  const found = tracks.map((track, index) => (serve[index] && (baseKey(track.name) === base || baseKey(track.name) === key) ? index : -1)).filter((index) => index >= 0);
  return found.length === 1 ? found[0] : -1;
}

export const emptyProgress = (): DayProgress => ({ heard: [], last: -1, breaks: [], intervalos: [], inOrder: true, complete: false, tacada: false, heardSec: 0, lastAt: null, completeAt: null });

/**
 * O progresso do dia a partir das audições: a mesma faixa repetida conta uma
 * vez; uma faixa fora da vez vira quebra; parar e voltar na seguinte é um
 * intervalo, não quebra; a tacada é uma corrida da faixa 1 à última, cada uma
 * emendada na anterior, com a folga de virar o disco no meio.
 */
export function dayProgress(tracks: ClassicTrack[], artists: string[], listens: Listen[]): DayProgress {
  const progress = emptyProgress();
  if (!tracks.length) return progress;
  const heard = new Set<number>();
  const virada = tracks.length > 2 ? ladoB(tracks.length) : -1;
  const matched = listens
    .map((listen) => ({ at: listen.at, index: trackIndex(tracks, artists, listen) }))
    .filter((row) => row.index >= 0)
    .sort((x, y) => x.at - y.at);
  let previous: { at: number; index: number } | null = null;
  let runFrom = -1;
  // a hora de cada faixa já contada: a mesma tocada pode chegar de novo, de outra fonte, com a hora do fim no lugar da do começo
  const contada = new Map<number, number>();
  for (const row of matched) {
    const antes = contada.get(row.index);
    if (antes !== undefined && row.at - antes <= tracks[row.index].durationSec + MESMA_TOCADA_SEC) continue;
    contada.set(row.index, row.at);
    const respiro = row.index === virada ? VIRADA_SEC : GAP_SEC;
    const contiguous = previous !== null && row.index === previous.index + 1 && row.at - previous.at <= tracks[previous.index].durationSec + respiro;
    const fresh = !heard.has(row.index);
    if (!progress.complete) {
      if (!previous && row.index !== 0) progress.breaks.push({ at: row.index, kind: "ordem" });
      else if (previous && !contiguous && fresh) {
        if (row.index === previous.index + 1) progress.intervalos.push({ at: row.index });
        else progress.breaks.push({ at: row.index, kind: "ordem" });
      }
    }
    runFrom = contiguous && runFrom >= 0 ? runFrom : row.index === 0 ? 0 : -1;
    if (runFrom === 0 && row.index === tracks.length - 1) progress.tacada = true;
    if (fresh) { heard.add(row.index); progress.last = row.index; }
    progress.lastAt = row.at;
    previous = row;
    if (heard.size === tracks.length && !progress.complete) { progress.complete = true; progress.completeAt = row.at; }
  }
  progress.heard = [...heard].sort((x, y) => x - y);
  progress.heardSec = progress.heard.reduce((sum, index) => sum + tracks[index].durationSec, 0);
  progress.inOrder = progress.breaks.length === 0;
  return progress;
}

/** O disco fechou inteiro e na ordem, com ou sem intervalo: é isso que a edição comemora. A tacada é um jeito de chegar lá. */
export const fechouNaOrdem = (p: { complete: boolean; tacada: boolean; breaks: number | readonly unknown[] }) =>
  p.complete && (p.tacada || (typeof p.breaks === "number" ? p.breaks : p.breaks.length) === 0);

/** O resumo que fica guardado quando o dia acaba: o mínimo pra tabela, o calendário e as edições anteriores. */
export interface DayResult {
  heard: number; total: number; last: number; breaks: number; complete: boolean; tacada: boolean;
  /** Os intervalos do dia. Os resultados guardados antes dele não têm, e contavam a pausa como quebra. */
  intervalos?: number;
  /** Quais faixas foram ouvidas no dia: é com elas que as voltas de depois completam o disco. Falta nos dias antigos sem audição guardada. */
  ouvidas?: number[];
  /** A versão da conta que fechou o dia; sem ela, a 1ª (antes da tocada repetida deixar de derrubar a tacada). A 3ª guarda quais faixas foram ouvidas. */
  contagem?: number;
}
/** A conta de hoje. Subir este número faz os dias fechados por uma conta mais velha serem recontados uma vez. */
export const CONTAGEM = 3;
export const resultOf = (progress: DayProgress, total: number): DayResult =>
  ({ heard: progress.heard.length, total, last: progress.last, breaks: progress.breaks.length, intervalos: progress.intervalos.length, complete: progress.complete, tacada: progress.tacada, ouvidas: progress.heard, contagem: CONTAGEM });

/**
 * O placar recontado, se vale trocar o guardado por ele: só com a conta nova
 * e sem perder faixa (uma audição que saiu do banco não desfaz o que contou).
 */
export function recontado(guardado: DayResult, novo: DayResult): DayResult {
  if (novo.heard < guardado.heard || novo.total !== guardado.total) return { ...guardado, contagem: CONTAGEM };
  return { ...novo, contagem: CONTAGEM };
}

/** Um dia incompleto de antes, com as faixas ouvidas preenchidas pelas audições que ainda existem. O placar dele não muda. */
export function comFaixas(guardado: DayResult, lido: DayResult): DayResult {
  const serve = lido.total === guardado.total && lido.heard >= guardado.heard;
  return { ...guardado, ...(serve ? { ouvidas: lido.ouvidas } : {}), contagem: CONTAGEM };
}
