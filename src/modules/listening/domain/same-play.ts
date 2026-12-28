/*
 * A mesma tocada guardada duas vezes. O ListenBrainz junta o que chega de mais
 * de um lugar, e cada um manda a hora de um jeito: um a do começo da faixa, o
 * outro a do fim. Aí toda música entra em dobro, com a duração dela entre uma
 * cópia e a outra. Ouvir duas vezes seguidas dá o mesmo intervalo, então o
 * intervalo sozinho não prova nada. O que prova é a emenda: no mesmo segundo
 * em que uma faixa acaba, outra começa, e isso só aparece com as duas horas.
 */

import { editionlessTitle, recordingText } from "@/lib/music/recording-match";

export interface Play {
  artist: string;
  track: string;
  /** Segundos UTC. */
  at: number;
  durationSec?: number | null;
}

/** O fim de uma faixa e o começo da seguinte, vistos por dois lugares, batem com essa folga. */
const EMENDA_SEC = 5;
/** Tão perto assim do começo da mesma faixa, não deu tempo de ouvir de novo. */
const MESMO_COMECO_SEC = 30;
/** Com a emenda provada, a faixa ainda pode ter ficado pausada no meio. */
const PAUSA_SEC = 20 * 60;
/** Sem emenda, a cópia tem que cair no fim da faixa: a duração, mais isto. */
const FOLGA_SEC = 90;
/** Sem saber a duração, uma faixa solta não passa disso. */
const SEM_DURACAO_SEC = 8 * 60;
/** Faixa solta só conta como cópia se houve emenda provada nesse tempo em volta. */
const EM_VOLTA_SEC = 24 * 60 * 60;

const plain = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const titleOf = (track: string) => recordingText(plain(editionlessTitle(track)));

/** "Lauryn Hill" e "Ms. Lauryn Hill", "30 Seconds to Mars" e "Thirty Seconds To Mars": um nome dentro do outro, ou uma palavra de peso em comum. */
function sameArtist(x: string, y: string): boolean {
  if (x === y || x.includes(y) || y.includes(x)) return true;
  const words = new Set(x.split(" ").filter((word) => word.length >= 4));
  return y.split(" ").some((word) => words.has(word));
}

/**
 * As cópias: índice da cópia → índice da tocada que ela repete. A que fica é
 * sempre a primeira, que tem a hora do começo. Na dúvida, não é cópia.
 */
export function findCopies(plays: readonly Play[]): Map<number, number> {
  const rows = plays.map((play, index) => ({ ...play, index, title: titleOf(play.track), name: recordingText(plain(play.artist)) }))
    .sort((x, y) => x.at - y.at || x.index - y.index);
  type Row = (typeof rows)[number];
  const same = (x: Row, y: Row) => Boolean(x.title) && x.title === y.title && sameArtist(x.name, y.name);

  /** Outra música marcada no mesmo instante: ali uma acabou e a outra começou. */
  const emenda = rows.map((row, i) => {
    for (let j = i - 1; j >= 0 && row.at - rows[j].at <= EMENDA_SEC; j -= 1) if (rows[j].title !== row.title) return true;
    for (let j = i + 1; j < rows.length && rows[j].at - row.at <= EMENDA_SEC; j += 1) if (rows[j].title !== row.title) return true;
    return false;
  });

  const pass = (emVolta: (at: number) => boolean) => {
    const copies = new Map<number, number>();
    const provadas: number[] = [];
    /** As tocadas abertas: já têm o começo, ainda não têm a cópia do fim. */
    const abertas: Array<{ row: Row; i: number; fim: boolean }> = [];
    rows.forEach((row, i) => {
      while (abertas.length && row.at - abertas[0].row.at > PAUSA_SEC) abertas.shift();
      for (let k = abertas.length - 1; k >= 0; k -= 1) {
        const tocada = abertas[k];
        if (!same(tocada.row, row)) continue;
        const depois = row.at - tocada.row.at;
        if (depois < MESMO_COMECO_SEC) { copies.set(row.index, tocada.row.index); return; }
        if (tocada.fim) break;
        const duracao = tocada.row.durationSec ?? row.durationSec;
        const cabe = depois <= (duracao ? duracao + FOLGA_SEC : SEM_DURACAO_SEC);
        const naEmenda = emenda[i] || (emenda[tocada.i] && cabe);
        if (!naEmenda && !(cabe && emVolta(row.at))) break;
        tocada.fim = true;
        copies.set(row.index, tocada.row.index);
        if (naEmenda) provadas.push(row.at);
        return;
      }
      abertas.push({ row, i, fim: false });
    });
    return { copies, provadas };
  };

  const { provadas } = pass(() => false);
  return pass((at) => provadas.some((other) => Math.abs(other - at) <= EM_VOLTA_SEC)).copies;
}
