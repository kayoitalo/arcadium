import type { ClassicTrack, DayProgress, DayResult } from "./progress";

/**
 * A primeira página: o chapéu, a manchete e a linha fina saem do estado da
 * escuta, sem IA. Entre asteriscos fica o trecho que a caneta grifa.
 */
export interface Manchete { chapeu: string; h: string; fina: string; extra: boolean }

const minutes = (seconds: number) => Math.max(1, Math.round(seconds / 60));
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export function todayHeadline(input: { title: string; tracks: ClassicTrack[]; progress: DayProgress; playing: number }): Manchete {
  const { title, tracks, progress, playing } = input;
  const n = tracks.length, total = tracks.reduce((sum, track) => sum + track.durationSec, 0), heard = progress.heard.length;
  const playingName = playing >= 0 ? tracks[playing]?.name : null;
  if (progress.tacada) return { chapeu: "edição extra", h: "De uma *tacada!*", fina: `${plural(n, "faixa", "faixas")}, ${minutes(total)} minutos, sem parar. ${title} entra pros clássicos, com círculo e tudo.`, extra: true };
  if (progress.complete) {
    const q = progress.breaks.length;
    return { chapeu: "fechou", h: `${title} inteiro, *aos pedaços*`, fina: `${n} de ${n}, com ${plural(q, "quebra", "quebras")}. Conta do mesmo jeito e vai pra estante.`, extra: false };
  }
  if (!progress.inOrder) {
    const chapeu = playingName ? "ao vivo" : "última hora";
    const fina = playingName ? `Agora toca ${playingName}. Terminando, o disco conta inteiro; o círculo fica pra outro dia.` : "Terminando, o disco conta inteiro. O círculo de uma tacada fica pra outro dia.";
    const last = progress.breaks[progress.breaks.length - 1];
    if (last.kind === "ordem") return { chapeu, h: `*${tracks[last.at]?.name ?? "Uma faixa"}* fura a fila e a ordem vai pro espaço`, fina, extra: false };
    return { chapeu, h: "Uma pausa *quebra a sequência*", fina, extra: false };
  }
  if (playingName && heard === 0) return { chapeu: "ao vivo", h: `Começou: *${title}* tá no ar`, fina: `Primeira faixa: ${playingName}. Segura até a última sem parar.`, extra: false };
  if (playingName) return { chapeu: "ao vivo", h: `Na ordem e sem parar: *${Math.min(n, heard + 1)} de ${n}*`, fina: `Agora toca ${playingName}.`, extra: false };
  if (heard) {
    const left = total - progress.heardSec;
    return { chapeu: "intervalo", h: `${title} para na *faixa ${heard}*, por enquanto`, fina: `Faltam ${plural(n - heard, "faixa", "faixas")}, uns ${minutes(left)} minutos. Voltando logo, a sequência segue de pé.`, extra: false };
  }
  return { chapeu: "hoje nas bancas", h: `${title} chega hoje e desafia: *${minutes(total)} minutos* sem parar`, fina: `${plural(n, "faixa", "faixas")}. Se tu ouvir na ordem e de uma vez, a caneta circula essa manchete.`, extra: false };
}

/** A manchete de um dia que já passou, como ficou na edição anterior. */
export function pastHeadline(title: string, result: DayResult | null): string {
  if (!result || result.heard === 0) return `${title} ficou na banca`;
  if (result.tacada) return `${title} de uma tacada`;
  if (result.complete) return `${title} fecha, aos pedaços`;
  return `${title} para em ${result.heard} de ${result.total}`;
}
