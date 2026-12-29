import { tally, type Box, type Point } from "@/components/amigo/gestures";

/*
 * O desenho da volta de um disco do Clássico: a seta mede o tempo entre o dia
 * dele e a primeira volta, e a mão conta as faixas de cada dia. Puro, sem DOM.
 */

/** A seta sai do dia do disco e para antes do primeiro risquinho. Sem espaço pra medida no vão, a linha vai inteira. */
export function setaDaVolta(saiu: Box, primeira: Box, medida: string): { pe: Point[]; vao: Point[]; ponta: Point[]; partida: [Point[], Point[]] | null; meio: Point } {
  const y = saiu.top + 9, x0 = saiu.left + 1, x1 = Math.max(x0 + 24, primeira.left - 16), x = (x0 + x1) / 2;
  const folga = (medida.length * 8.4 + 20) / 2;
  return {
    pe: [{ x: x0, y: saiu.top + saiu.height }, { x: x0, y }],
    vao: [{ x: x0, y }, { x: x1, y }],
    ponta: [{ x: x1 - 7, y: y - 5 }, { x: x1, y }, { x: x1 - 7, y: y + 5 }],
    partida: x1 - x0 > folga * 2 + 24 ? [[{ x: x0, y }, { x: x - folga, y }], [{ x: x + folga, y }, { x: x1, y }]] : null,
    meio: { x, y },
  };
}

/** As faixas do dia em risquinhos, encolhidos se não couberem; o disco inteiro é um visto. */
export function contaDoDia(lugar: Box, faixas: number, inteiro: boolean): Point[][] {
  const base = lugar.top + lugar.height, cheio = Math.min(lugar.height, 34);
  if (inteiro) return [[{ x: lugar.left + 1, y: base - cheio * 0.42 }, { x: lugar.left + 13, y: base - 3 }, { x: lugar.left + 46, y: base - cheio }]];
  const altura = Math.min(cheio, (cheio * lugar.width) / Math.max(1, tally(faixas, cheio).width));
  return tally(faixas, altura).strokes.map((risco) => risco.map((p) => ({ x: lugar.left + p.x, y: base - altura + p.y })));
}

/** O nome sublinhado, subindo de leve no fim. */
export function sublinhado(nome: Box): Point[] {
  const y = nome.top + nome.height;
  return [{ x: nome.left - 1, y: y + 1 }, { x: nome.left + nome.width * 0.5, y: y + 0.4 }, { x: nome.left + nome.width + 2, y: y - 0.8 }];
}
