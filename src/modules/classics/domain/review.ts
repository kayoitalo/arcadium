/** O quanto o leitor já conhecia o disco quando escreveu. */
export const FAMILIARIDADES = ["primeira", "algumas", "conhecido"] as const;
export type Familiaridade = (typeof FAMILIARIDADES)[number];
export const FAMILIARIDADE_LABEL: Record<Familiaridade, string> = { primeira: "primeira vez", algumas: "conhecia algumas", conhecido: "velho conhecido" };

/** O que o leitor escreve: tudo é opcional, a estrela também, mas alguma coisa tem que ter. */
export interface Critica { rating: number | null; comment: string | null; familiaridade: Familiaridade | null; contexto: string | null }

/**
 * A crítica que vale, com o dia em que foi escrita. `revisavel`: é de outro
 * dia, então dá pra escrever a de uma volta sem perder esta. `anteriores` são
 * as que já foram guardadas assim, da mais nova pra mais antiga.
 */
export interface ClassicReview extends Critica { dia: string; revisavel: boolean; anteriores: Array<Critica & { dia: string }> }

export const REVIEW_MAX_CHARS = 4000;
export const CONTEXTO_MAX_CHARS = 120;

const ehFamiliaridade = (valor: unknown): valor is Familiaridade => FAMILIARIDADES.includes(valor as Familiaridade);

/** O que o banco guarda, lido com cuidado: nota fora de 1 a 5 é crítica sem nota, nunca zero. */
export function lerCritica(row: { rating: number | null; comment: string | null; familiaridade?: string | null; contexto?: string | null }): Critica {
  return { rating: row.rating || null, comment: row.comment, familiaridade: ehFamiliaridade(row.familiaridade) ? row.familiaridade : null, contexto: row.contexto ?? null };
}

/** Nota inteira entre 1 e 5, ou nenhuma; textos sem espaço sobrando, vazio vira nada. Sem nada escrito nem marcado, não é crítica. */
export function cleanReview(critica: Partial<Critica>): Critica | null {
  const rating = critica.rating ?? null;
  if (rating !== null && (!Number.isInteger(rating) || rating < 1 || rating > 5)) return null;
  const comment = (critica.comment ?? "").replace(/\s+\n/g, "\n").trim().slice(0, REVIEW_MAX_CHARS) || null;
  const contexto = (critica.contexto ?? "").replace(/\s+/g, " ").trim().slice(0, CONTEXTO_MAX_CHARS) || null;
  const familiaridade = ehFamiliaridade(critica.familiaridade) ? critica.familiaridade : null;
  return rating || comment || contexto || familiaridade ? { rating, comment, familiaridade, contexto } : null;
}
