/**
 * A matéria escrita à mão (pelo Claude, numa sessão de trabalho) pra um disco
 * da estante: vale pra qualquer dia e qualquer pessoa que pegar o disco, e
 * vem antes da do Gemini. As faixas vão pelo nome, não pelo número: a edição
 * da Apple decide a ordem no dia, e o nome casa com ela na hora de mostrar.
 *
 * Regra de apuração: só fato amplamente documentado. Na dúvida, fica de fora.
 */
export interface Materia {
  /**
   * As manchetes próprias do disco, nas duas pontas do dia: antes do play e
   * na tacada. Entre asteriscos, o trecho que a caneta grifa. As do meio
   * (na ordem, parou na faixa tal, quebrou) seguem as do jornal, que contam o andamento.
   */
  manchetes: { estreia: string; tacada: string };
  /** O parágrafo de abertura. */
  abre: string;
  /** Duas a quatro seções: quem fez, como foi feito, o que mudou, o que dizem. */
  secoes: Array<{ titulo: string; texto: string }>;
  /** Curiosidades curtas, pra contar na roda. */
  curiosidades: string[];
  /** As três que não dá pra perder, pelo nome da faixa, com o porquê começando em "pelo" ou "pela". */
  tres: Array<{ faixa: string; por: string }>;
  /** Uma coisa pra reparar em cada faixa, pelo nome dela. */
  notas: Record<string, string>;
}

/** Os limites que a página aguenta sem quebrar a diagramação. */
export const MATERIA_LIMITES = { estreia: 64, tacada: 28, abre: 640, secoes: 4, titulo: 40, texto: 720, curiosidades: 6, curiosidade: 280, por: 130, nota: 240 } as const;
