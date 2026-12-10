import { editionlessTitle, recordingText } from "@/lib/music/recording-match";

/** Uma faixa da edição usada no dia: nome e duração em segundos. */
export interface ClassicTrack { name: string; durationSec: number }

/** Uma audição do histórico: artista, faixa e quando começou (segundos UTC). */
export interface Listen { artist: string; track: string; at: number }

export type BreakKind = "pausa" | "ordem";

/** O que o histórico diz do disco do dia. */
export interface DayProgress {
  /** Índices ouvidos, em ordem de faixa. */
  heard: number[];
  /** O índice da última faixa nova ouvida; -1 sem nada. */
  last: number;
  /** As quebras: onde a sequência quebrou e por quê. */
  breaks: Array<{ at: number; kind: BreakKind }>;
  /** Ainda na ordem e sem parar (até aqui). */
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
export const GAP_SEC = 15 * 60;

const titleKey = (title: string) => recordingText(editionlessTitle(title));

/** "Paul & Linda McCartney" aceita "Paul McCartney"; "Milton Nascimento & Lô Borges" aceita "Milton Nascimento". */
export function artistMatches(expected: string[], found: string): boolean {
  const text = recordingText(found);
  if (!text) return false;
  return expected.some((name) => {
    const whole = recordingText(name);
    if (whole && (whole === text || whole.includes(text) || text.includes(whole))) return true;
    return name.split(/\s*(?:&|,|\band\b|\be\b|\bx\b)\s*/i).map(recordingText).filter((piece) => piece.length >= 4)
      .some((piece) => text === piece || text.includes(piece) || piece.includes(text));
  });
}

/** O que, num subtítulo, muda a música: aí ele continua valendo pra casar. */
const CHANGES_THE_MUSIC = /(?<![\p{L}\p{N}])(live|ao vivo|demo|acoustic|ac[uú]stic[oa]|remix|mix|instrumental|edit(?!ion)|cover|vers[aã]o|version|vivo|reprise|take|outtake|mono|part|parte|pt|movement|mvt)(?![\p{L}\p{N}])/iu;
const SUBTITLE = /\s*(?:[([][^()[\]]*[)\]]|\s[-–—]\s+.+)\s*$/;

/**
 * O título sem o subtítulo que só dá outro nome à mesma música: a Apple
 * escreve "Evil Woman (Don't Play Your Games with Me)", o Spotify só "Evil Woman".
 */
function baseKey(title: string): string {
  const clean = editionlessTitle(title);
  const match = SUBTITLE.exec(clean);
  if (!match || CHANGES_THE_MUSIC.test(match[0])) return titleKey(clean);
  return recordingText(clean.slice(0, match.index)) || titleKey(clean);
}

/** A faixa do disco que esta audição tocou; -1 quando não é deste disco. */
export function trackIndex(tracks: ClassicTrack[], artists: string[], listen: { artist: string; track: string }): number {
  if (!artistMatches(artists, listen.artist)) return -1;
  const key = titleKey(listen.track);
  if (!key) return -1;
  const keys = tracks.map((track) => titleKey(track.name));
  const exact = keys.indexOf(key);
  if (exact >= 0) return exact;
  // o nome curto de um lado e o longo do outro: só quando aponta pra uma faixa só
  const base = baseKey(listen.track);
  const whole = keys.filter((other) => other === base).length === 1 ? keys.indexOf(base) : -1;
  if (whole >= 0) return whole;
  const found = tracks.map((track, index) => (baseKey(track.name) === base || baseKey(track.name) === key ? index : -1)).filter((index) => index >= 0);
  return found.length === 1 ? found[0] : -1;
}

export const emptyProgress = (): DayProgress => ({ heard: [], last: -1, breaks: [], inOrder: true, complete: false, tacada: false, heardSec: 0, lastAt: null, completeAt: null });

/**
 * O progresso do dia a partir das audições: a mesma faixa repetida conta uma
 * vez; uma faixa fora da vez ou um intervalo grande vira quebra; a tacada é
 * uma corrida da faixa 1 à última, cada uma emendada na anterior.
 */
export function dayProgress(tracks: ClassicTrack[], artists: string[], listens: Listen[]): DayProgress {
  const progress = emptyProgress();
  if (!tracks.length) return progress;
  const heard = new Set<number>();
  const matched = listens
    .map((listen) => ({ at: listen.at, index: trackIndex(tracks, artists, listen) }))
    .filter((row) => row.index >= 0)
    .sort((x, y) => x.at - y.at);
  let previous: { at: number; index: number } | null = null;
  let runFrom = -1;
  for (const row of matched) {
    if (previous && row.index === previous.index && row.at - previous.at < tracks[row.index].durationSec) continue;
    const contiguous = previous !== null && row.index === previous.index + 1 && row.at - previous.at <= tracks[previous.index].durationSec + GAP_SEC;
    const fresh = !heard.has(row.index);
    if (!progress.complete) {
      if (!previous && row.index !== 0) progress.breaks.push({ at: row.index, kind: "ordem" });
      else if (previous && !contiguous && fresh) progress.breaks.push({ at: row.index, kind: row.index === previous.index + 1 ? "pausa" : "ordem" });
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

/** O resumo que fica guardado quando o dia acaba: o mínimo pra tabela, o calendário e as edições anteriores. */
export interface DayResult { heard: number; total: number; last: number; breaks: number; complete: boolean; tacada: boolean }
export const resultOf = (progress: DayProgress, total: number): DayResult =>
  ({ heard: progress.heard.length, total, last: progress.last, breaks: progress.breaks.length, complete: progress.complete, tacada: progress.tacada });
