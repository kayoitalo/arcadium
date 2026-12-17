/**
 * As faixas favoritas: uma marca discreta numa faixa do disco e, se quiser,
 * uma anotação a lápis. Nada obrigatório, nada de placar: a crítica do disco
 * segue sendo a nota de 1 a 5 do caderno.
 */

/** Uma favorita: a faixa (índice na edição) e a anotação, se tiver. */
export interface Favorita { i: number; nota: string | null }

export const FAVORITA_NOTA_MAX = 280;

/** A anotação sem espaço sobrando e no tamanho de um bilhete; vazia vira nada. */
export function limpaNotaFavorita(nota: string | null | undefined): string | null {
  const texto = (nota ?? "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim().slice(0, FAVORITA_NOTA_MAX);
  return texto || null;
}

/** As linhas do banco viram as favoritas de um disco, na ordem das faixas, só as que existem na edição. */
export function favoritasDoDisco(linhas: Array<{ faixa: number; nota: string | null }>, totalFaixas: number): Favorita[] {
  return linhas.filter((l) => Number.isInteger(l.faixa) && l.faixa >= 0 && l.faixa < totalFaixas)
    .sort((x, y) => x.faixa - y.faixa).map((l) => ({ i: l.faixa, nota: l.nota }));
}
