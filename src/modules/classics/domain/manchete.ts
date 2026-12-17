import { ladoB, type ClassicTrack, type DayProgress, type DayResult } from "./progress";

/**
 * A primeira página: o chapéu, a manchete e a linha fina saem do estado da
 * escuta, sem IA. Entre asteriscos fica o trecho que a caneta grifa.
 */
export interface Manchete { chapeu: string; h: string; fina: string; extra: boolean }

const minutes = (seconds: number) => Math.max(1, Math.round(seconds / 60));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const TEMPOS = ["", "", "dois", "três", "quatro", "cinco", "seis"];
const tempos = (n: number) => `${TEMPOS[n] ?? n} tempos`;

/**
 * Como o disco fechou, sem a tacada: na ordem, em tempos (a pausa é a rotina,
 * não defeito); fora da ordem, aos pedaços. `intervalos` ausente é resultado
 * guardado antes do intervalo existir, quando a pausa contava como quebra.
 */
function fechouSemTacada(title: string, n: number, breaks: number, intervalos: number | undefined, proprias?: { estreia: string } | null): Manchete {
  if (breaks === 0 && intervalos) return { chapeu: "fechou", h: proprias?.estreia ?? `${title} inteiro, *em ${tempos(intervalos + 1)}*`, fina: `${n} de ${n}, na ordem, com ${plural(intervalos, "intervalo", "intervalos")}.`, extra: false };
  if (breaks === 0) return { chapeu: "fechou", h: proprias?.estreia ?? `${title} inteiro, *na ordem*`, fina: `${n} de ${n}, do começo ao fim.`, extra: false };
  return { chapeu: "fechou", h: proprias?.estreia ?? `${title} inteiro, *aos pedaços*`, fina: `${n} de ${n}, com ${plural(breaks, "quebra", "quebras")}${intervalos === undefined ? "" : " na ordem"}.`, extra: false };
}

/**
 * `segunda`: o disco voltou pela repescagem, depois de ficar na banca.
 * `proprias`: as manchetes escritas pro disco, que trocam a de estreia e a da tacada.
 * `edicao2`: é a 2ª edição do dia; antes do play, o chapéu diz isso em vez de "hoje nas bancas".
 */
export function todayHeadline(input: { title: string; tracks: ClassicTrack[]; progress: DayProgress; playing: number; segunda?: boolean; proprias?: { estreia: string; tacada: string } | null; edicao2?: boolean }): Manchete {
  const { title, tracks, progress, playing, segunda, proprias, edicao2 } = input;
  const nasBancas = edicao2 ? "2ª edição" : "hoje nas bancas";
  const n = tracks.length, total = tracks.reduce((sum, track) => sum + track.durationSec, 0), heard = progress.heard.length;
  const playingName = playing >= 0 ? tracks[playing]?.name : null;
  if (progress.tacada) return { chapeu: "edição extra", h: proprias?.tacada ?? "De uma *tacada!*", fina: `${plural(n, "faixa", "faixas")}, ${minutes(total)} minutos, sem parar.`, extra: true };
  // a manchete escrita pro disco continua valendo: o chapéu e a linha fina contam como fechou
  if (progress.complete) return fechouSemTacada(title, n, progress.breaks.length, progress.intervalos.length, proprias);
  if (!progress.inOrder) {
    const chapeu = playingName ? "ao vivo" : "última hora";
    const fina = playingName ? `Agora toca ${playingName}.` : `${heard} de ${plural(n, "faixa", "faixas")}.`;
    const last = progress.breaks[progress.breaks.length - 1];
    return { chapeu, h: `*${tracks[last.at]?.name ?? "Uma faixa"}* fura a fila e a ordem vai pro espaço`, fina, extra: false };
  }
  if (playingName && heard === 0) return { chapeu: "ao vivo", h: `Começou: *${title}* tá no ar`, fina: `Primeira faixa: ${playingName}.`, extra: false };
  const voltou = progress.intervalos[progress.intervalos.length - 1];
  // voltou de onde parou: é notícia boa, não falta
  if (playingName && voltou && voltou.at === playing) return { chapeu: "ao vivo", h: `Voltou de onde parou: *faixa ${playing + 1}*`, fina: `Agora toca ${playingName}.`, extra: false };
  if (playingName) return { chapeu: "ao vivo", h: progress.intervalos.length ? `Na ordem: *${Math.min(n, heard + 1)} de ${n}*` : `Na ordem e sem parar: *${Math.min(n, heard + 1)} de ${n}*`, fina: `Agora toca ${playingName}.`, extra: false };
  if (heard) {
    const left = total - progress.heardSec;
    // parou no fim do Lado A: é a hora de virar o disco, como na vitrola
    if (n > 2 && heard === ladoB(n) && progress.last === heard - 1) return { chapeu: "intervalo", h: `Hora de virar o disco: *Lado B*`, fina: `O Lado A acabou. O B tem ${plural(n - heard, "faixa", "faixas")}, uns ${minutes(left)} minutos.`, extra: false };
    return { chapeu: "intervalo", h: `${title} para na *faixa ${heard}*, por enquanto`, fina: `Faltam ${plural(n - heard, "faixa", "faixas")}, uns ${minutes(left)} minutos. O disco espera.`, extra: false };
  }
  if (segunda) return { chapeu: edicao2 ? "2ª edição" : "segunda chance", h: `${title} volta às bancas: *${minutes(total)} minutos* sem parar`, fina: `Ficou na banca da outra vez. ${plural(n, "faixa", "faixas")}, do começo ao fim.`, extra: false };
  if (proprias) return { chapeu: nasBancas, h: proprias.estreia, fina: `${plural(n, "faixa", "faixas")}, ${minutes(total)} minutos, do começo ao fim.`, extra: false };
  return { chapeu: nasBancas, h: `${title} chega hoje e desafia: *${minutes(total)} minutos* sem parar`, fina: `${plural(n, "faixa", "faixas")}, do começo ao fim.`, extra: false };
}

/**
 * A primeira página de uma edição que já passou, pra quem volta nela pelo
 * calendário: chapéu, manchete com o grifo e linha fina, contando como o dia
 * terminou. A estreia e a tacada usam as manchetes escritas pro disco, quando
 * ele tem. `null` é um dia que ainda não fechou a conta.
 */
export function pastManchete(title: string, result: DayResult | null, proprias?: { estreia: string; tacada: string } | null, tracks: ClassicTrack[] = []): Manchete {
  const n = result?.total || tracks.length, total = tracks.reduce((sum, track) => sum + track.durationSec, 0);
  if (!result) return { chapeu: "na gráfica", h: `${title} *ainda fechando* a conta`, fina: "O placar desse dia ainda está sendo contado.", extra: false };
  if (result.heard === 0) return { chapeu: "ficou na banca", h: `${title} *ficou na banca*`, fina: `Nenhuma das ${plural(n, "faixa", "faixas")} tocou nesse dia.`, extra: false };
  if (result.tacada) return { chapeu: "edição extra", h: proprias?.tacada ?? `${title} de uma *tacada*`, fina: `${plural(n, "faixa", "faixas")}${total ? `, ${minutes(total)} minutos` : ""}, sem parar.`, extra: true };
  if (result.complete) return fechouSemTacada(title, n, result.breaks, result.intervalos, proprias);
  return { chapeu: "pela metade", h: `${title} para em *${result.heard} de ${result.total}*`, fina: `${plural(result.heard, "faixa ouvida", "faixas ouvidas")} de ${n}${result.breaks ? `, com ${plural(result.breaks, "quebra", "quebras")}` : ""}.`, extra: false };
}
