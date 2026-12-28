import type { ConversationMoment } from "./conversation.types";

/**
 * Os assuntos que a visita pode ler. "O dia" conta as últimas 24 horas do
 * dono e nunca entra. Dos outros, a prova que diz quando uma música tocou só
 * aparece depois que a última audição dela passou de `until`; a que só conta
 * (os mais tocados, as décadas) não data nada e fica.
 */
export function momentsUntil(moments: ConversationMoment[], until: Date): ConversationMoment[] {
  return moments.filter(({ period, evidence }) =>
    period !== "1d" && (!("lastAt" in evidence) || Date.parse(evidence.lastAt) < until.getTime()));
}
