import { bracket, circle, type Box, type Point } from "@/components/amigo/gestures";
import { boxOf, textLines } from "@/components/amigo/measure";
import type { TraceGesture, WaveSpec } from "@/components/amigo/trace";
import type { Evidence } from "@/modules/conversation/domain/conversation.types";
import { contaDoDia, setaDaVolta } from "./risquinhos";

/*
 * O que a caneta faz nas provas do que só acontece de vez em quando. Um gesto
 * que diz o fato em cada uma e, com som, a corda no lugar dele.
 */

interface Desenho { gestures: TraceGesture[]; wave: WaveSpec | null }

/** As duas caixas numa só: o oval abraça o gênero e quem o trouxe. */
export function juntas(a: Box, b: Box): Box {
  const left = Math.min(a.left, b.left), top = Math.min(a.top, b.top);
  return { left, top, width: Math.max(a.left + a.width, b.left + b.width) - left, height: Math.max(a.top + a.height, b.top + b.height) - top };
}

/** O fio embaixo da última linha de um nome, sem passar de onde o nome é cortado. */
function fioDoNome(nome: HTMLElement, origin: DOMRect): Point[] | null {
  const { lines, size } = textLines(nome, origin), line = lines[lines.length - 1];
  if (!line) return null;
  const box = boxOf(nome, origin), right = Math.min(line.right, box.left + box.width), y = line.baseline + size * 0.2;
  return [{ x: line.left - 1, y: y + 0.6 }, { x: line.left + (right - line.left) * 0.5, y }, { x: right + 2, y: y - 1.2 }];
}

export function canetaDaProva(
  evidence: Evidence | null | undefined,
  part: (name: string) => HTMLElement | undefined,
  origin: DOMRect,
  { index, live, dim, thin }: { index: number; live: boolean; dim: boolean; thin: number },
): Desenho {
  const gestures: TraceGesture[] = [];
  let wave: WaveSpec | null = null;
  const risca = (name: string, strokes: Point[][], look: Partial<TraceGesture> = {}) =>
    gestures.push({ id: `${index}:${name}`, layer: "over", strokes, width: thin, dim, ...look });
  /** Tocando, a linha vira corda no mesmo lugar; ela só desce, pra não subir na letra. */
  const corda = (name: string, base: Point[] | null) => {
    if (!base) return;
    if (live) wave = { base, amp: 6, inPlace: true, outwardFrom: { x: base[0].x, y: base[0].y - 1000 }, width: thin };
    else risca(name, [base]);
  };
  /** O oval em volta do que é fora do comum; tocando, incha pra fora. */
  const oval = (name: string, box: Box) => {
    const id = `${index}:${name}`, volta = circle(box, id, 9, { exponent: 3.6 });
    if (live) wave = { base: volta, amp: 7, inPlace: true, outwardFrom: { x: box.left + box.width / 2, y: box.top + box.height / 2 }, width: thin };
    else risca(name, [volta]);
  };

  if (evidence?.kind === "loop") {
    const conta = part("conta"), nome = part("nome");
    if (conta) risca("conta", contaDoDia(boxOf(conta, origin), evidence.times, false), { width: Math.max(2.2, thin), join: "round", quick: true });
    if (nome) corda("nome", fioDoNome(nome, origin));
  } else if (evidence?.kind === "comeback") {
    const antes = part("antes"), voltou = part("voltou");
    if (antes && voltou) {
      const { pe, vao, ponta } = setaDaVolta(boxOf(antes, origin), boxOf(voltou, origin), "");
      risca("sumico", live ? [pe, ponta] : [pe, vao, ponta], { cap: "square", join: "miter" });
      if (live) wave = { base: vao, amp: 16, inPlace: true, outwardFrom: { x: vao[0].x, y: vao[0].y - 1000 }, width: thin, cap: "square" };
    }
  } else if (evidence?.kind === "debut") {
    const quando = part("quando");
    if (quando) oval("quando", boxOf(quando, origin));
  } else if (evidence?.kind === "night") {
    const first = part("linha:0"), last = part(`linha:${evidence.steps.length - 1}`);
    if (first && last) risca("noite", [bracket(juntas(boxOf(first, origin), boxOf(last, origin)), "left", 10, 7)]);
    // a faixa citada na frase; leituras antigas não guardam qual, e aí era a que abriu a noite
    const nome = part(`nome:${Math.max(0, evidence.steps.findIndex((step) => step.track === evidence.previewTrack))}`);
    if (nome) corda("nome", fioDoNome(nome, origin));
  } else if (evidence?.kind === "outlier") {
    const genero = part("fora:genero"), quem = part("fora:quem");
    if (genero && quem) oval("fora", juntas(boxOf(genero, origin), boxOf(quem, origin)));
  }
  return { gestures, wave };
}
