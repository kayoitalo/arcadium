import type { ClassicTrack, DayProgress, DayResult } from "./progress";

/**
 * A primeira página: o chapéu, a manchete e a linha fina saem do estado da
 * escuta, sem IA. Entre asteriscos fica o trecho que a caneta grifa.
 */
export interface Manchete { chapeu: string; h: string; fina: string; extra: boolean }

const minutes = (seconds: number) => Math.max(1, Math.round(seconds / 60));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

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
  if (progress.complete) {
    const q = progress.breaks.length;
    return { chapeu: "fechou", h: `${title} inteiro, *aos pedaços*`, fina: `${n} de ${n}, com ${plural(q, "quebra", "quebras")}.`, extra: false };
  }
  if (!progress.inOrder) {
    const chapeu = playingName ? "ao vivo" : "última hora";
    const fina = playingName ? `Agora toca ${playingName}.` : `${heard} de ${plural(n, "faixa", "faixas")}.`;
    const last = progress.breaks[progress.breaks.length - 1];
    if (last.kind === "ordem") return { chapeu, h: `*${tracks[last.at]?.name ?? "Uma faixa"}* fura a fila e a ordem vai pro espaço`, fina, extra: false };
    return { chapeu, h: "Uma pausa *quebra a sequência*", fina, extra: false };
  }
  if (playingName && heard === 0) return { chapeu: "ao vivo", h: `Começou: *${title}* tá no ar`, fina: `Primeira faixa: ${playingName}.`, extra: false };
  if (playingName) return { chapeu: "ao vivo", h: `Na ordem e sem parar: *${Math.min(n, heard + 1)} de ${n}*`, fina: `Agora toca ${playingName}.`, extra: false };
  if (heard) {
    const left = total - progress.heardSec;
    return { chapeu: "intervalo", h: `${title} para na *faixa ${heard}*, por enquanto`, fina: `Faltam ${plural(n - heard, "faixa", "faixas")}, uns ${minutes(left)} minutos.`, extra: false };
  }
  if (segunda) return { chapeu: edicao2 ? "2ª edição" : "segunda chance", h: `${title} volta às bancas: *${minutes(total)} minutos* sem parar`, fina: `Ficou na banca da outra vez. ${plural(n, "faixa", "faixas")}, do começo ao fim.`, extra: false };
  if (proprias) return { chapeu: nasBancas, h: proprias.estreia, fina: `${plural(n, "faixa", "faixas")}, ${minutes(total)} minutos, do começo ao fim.`, extra: false };
  return { chapeu: nasBancas, h: `${title} chega hoje e desafia: *${minutes(total)} minutos* sem parar`, fina: `${plural(n, "faixa", "faixas")}, do começo ao fim.`, extra: false };
}

/** A manchete de um dia que já passou, como ficou na edição anterior. */
export function pastHeadline(title: string, result: DayResult | null): string {
  if (!result || result.heard === 0) return `${title} ficou na banca`;
  if (result.tacada) return `${title} de uma tacada`;
  if (result.complete) return `${title} fecha, aos pedaços`;
  return `${title} para em ${result.heard} de ${result.total}`;
}

/**
 * A manchete de uma edição que já passou, pro arquivo: chapéu e manchete com o
 * grifo, contando como o dia terminou. A tacada usa a manchete escrita pro
 * disco, quando ele tem. `null` é um dia que ainda não fechou a conta.
 */
export function pastManchete(title: string, result: DayResult | null, proprias?: { estreia: string; tacada: string } | null): { chapeu: string; h: string } {
  if (!result) return { chapeu: "na gráfica", h: `${title} *ainda fechando* a conta` };
  if (result.heard === 0) return { chapeu: "ficou na banca", h: `${title} *ficou na banca*` };
  if (result.tacada) return { chapeu: "edição extra", h: proprias?.tacada ?? `${title} de uma *tacada*` };
  if (result.complete) return { chapeu: "fechou", h: `${title} inteiro, *aos pedaços*` };
  return { chapeu: "pela metade", h: `${title} para em *${result.heard} de ${result.total}*` };
}
