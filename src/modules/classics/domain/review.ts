/** A crítica do leitor: de 1 a 5 estrelas e, se quiser, umas linhas. */
export interface ClassicReview { rating: number; comment: string | null }

export const REVIEW_MAX_CHARS = 1000;

/** Nota inteira entre 1 e 5; comentário sem espaço sobrando, vazio vira nada. */
export function cleanReview(rating: number, comment: string | null | undefined): ClassicReview | null {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return null;
  const text = (comment ?? "").replace(/\s+\n/g, "\n").trim().slice(0, REVIEW_MAX_CHARS);
  return { rating, comment: text || null };
}
