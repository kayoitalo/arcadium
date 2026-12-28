/** O disco do Clássico num dia do calendário: até onde foi e a nota dele. */
export interface DiscoDoDia {
  dayKey: string; slot: number; title: string; artist: string; coverUrl: string | null;
  ouvidas: number; total: number; inteiro: boolean;
  /** O dia dele ainda não acabou. */
  aberto: boolean;
  nota: number | null;
}

/** As audições de um dia em três: do disco do dia, de um disco que voltou, e por conta de quem ouve. */
export interface EscutaDoDia { doDia: number; volta: number; livre: number; /** Quem mais tocou por conta própria. */ solto: { nome: string; plays: number } | null }

/** A manchete de um dia do calendário: o disco do dia, a não ser que outro nome tenha tocado mais. */
export function mancheteDoDia(numero: number, escuta: EscutaDoDia | null, disco: DiscoDoDia | null, maisTocado: string | null, plays: number): string {
  const dia = `No dia ${numero}, `;
  if (disco) {
    if (escuta?.solto && escuta.solto.plays > escuta.doDia) return `${dia}${escuta.solto.nome} tocou mais que o disco.`;
    if (disco.inteiro) return `${dia}${disco.title} foi até o fim.`;
    if (disco.ouvidas) return `${dia}${disco.title} ${disco.aberto ? "tá no meio" : "ficou no meio"}.`;
    return `${dia}${disco.title} ${disco.aberto ? "tá na banca" : "ficou na banca"}.`;
  }
  return maisTocado ? `${dia}o que mais tocou foi ${maisTocado}.` : `${dia}${plays === 1 ? "foi 1 audição" : `foram ${plays.toLocaleString("pt-BR")} audições`}.`;
}
