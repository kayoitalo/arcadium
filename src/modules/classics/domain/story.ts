/**
 * A matéria do disco do dia, escrita à mão pra cada disco do catálogo (ver
 * materias/). As faixas citadas vão por número, na ordem da edição.
 */
export interface ClassicStory {
  abre: string;
  secoes: Array<{ titulo: string; texto: string }>;
  /** As três que não dá pra perder. */
  tres: Array<{ faixa: number; por: string }>;
  /** Uma coisa pra reparar em cada faixa. */
  notas: Array<{ faixa: number; nota: string }>;
  curiosidades?: string[];
}
