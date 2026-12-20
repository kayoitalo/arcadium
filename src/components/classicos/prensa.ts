/*
 * A prensa: a folha se imprime na abertura, sem esmaecer. Cada pedaço marcado
 * com `data-prensa` entra do seu jeito, por máscara: o fio corre da esquerda,
 * as palavras da manchete sobem da linha delas, a capa sobe como cortina e o
 * corpo desce por baixo. No fim não fica nada no elemento: a animação só
 * existe enquanto roda.
 *
 *   fio      blocos de régua (as datas, o letreiro): abrem da esquerda pra direita
 *   palavra  as palavras da manchete, uma a uma, subindo da linha
 *   tinta    um bloco de texto que sobe da própria linha (chapéu, linha fina)
 *   capa     a foto: cortina de baixo pra cima
 *   corpo    o resto da primeira tela: desce em fila
 */

export type Parte = "fio" | "palavra" | "tinta" | "capa" | "corpo";
export const TUDO: Parte[] = ["fio", "palavra", "tinta", "capa", "corpo"];
/** A volta pra uma edição que já estava carregada: só a manchete, a linha fina e a capa, mais rápido. */
export const CURTA: Parte[] = ["palavra", "tinta", "capa"];

const SOBE = "cubic-bezier(.2,.8,.2,1)";

/** Imprime a folha: `a0` é quando começa (ms), `r` encolhe ou estica o tempo todo. `fim` resolve quando a última parte assenta; `para` tira tudo no meio. */
export function prensa(folha: HTMLElement, { a0 = 0, r = 1, partes = TUDO }: { a0?: number; r?: number; partes?: Parte[] } = {}) {
  const quer = new Set(partes), anims: Animation[] = [];
  const vai = (el: Element, frames: Keyframe[], dur: number, delay: number, easing = SOBE) =>
    anims.push(el.animate(frames, { duration: dur * r, delay: a0 + delay * r, easing, fill: "backwards" }));
  // só o que está na primeira tela: o que fica embaixo da dobra já está pronto quando a pessoa rolar
  const altura = window.innerHeight;
  const visivel = (el: Element) => el.getBoundingClientRect().top < altura;
  const de = (tipo: Parte) => (quer.has(tipo) ? [...folha.querySelectorAll(`[data-prensa="${tipo}"]`)].filter(visivel) : []);

  de("fio").forEach((el, k) => vai(el, [{ clipPath: "inset(-4px 100% -4px -4px)" }, { clipPath: "inset(-4px -4px -4px -4px)" }], 420, k * 45, "cubic-bezier(.2,.7,.2,1)"));
  // a palavra sobe por uma fresta parada na linha dela: a máscara desce junto com a palavra, e a soma fica no lugar
  de("palavra").forEach((el, k) => vai(el, [
    { transform: "translateY(100%)", clipPath: "inset(-30% -8% 100% -8%)" },
    { transform: "none", clipPath: "inset(-30% -8% -10% -8%)" },
  ], 520, 110 + k * 38));
  de("tinta").forEach((el, k) => vai(el, [
    { transform: "translateY(100%)", clipPath: "inset(-20% -4% 100% -4%)" },
    { transform: "none", clipPath: "inset(-20% -4% -10% -4%)" },
  ], 520, 60 + k * 300));
  de("capa").forEach((el) => vai(el, [
    { transform: "translateY(10px)", clipPath: "inset(100% -40px -40px -40px)" },
    { transform: "none", clipPath: "inset(-40px -40px -40px -40px)" },
  ], 340, 110));
  de("corpo").forEach((el, k) => vai(el, [
    { transform: "translateY(6px)", clipPath: "inset(0 0 100% 0)" },
    { transform: "none", clipPath: "inset(0 0 -20px 0)" },
  ], 460, 190 + k * 40, "cubic-bezier(.2,.7,.2,1)"));
  return {
    fim: Promise.all(anims.map((a) => a.finished)).then(() => true, () => false),
    para: () => anims.forEach((a) => a.cancel()),
  };
}
