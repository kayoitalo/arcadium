"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { reduzido } from "./kit";
import styles from "./espera.module.css";

/*
 * A espera do jornal: uma folha escura, picotada no meio. Enquanto a edição
 * roda, os furos do picote vão acendendo de cima pra baixo; quando ela chega,
 * a folha rasga no picote e as duas metades saem pros lados, com a edição já
 * se imprimindo por baixo. Falhou: o picote para e o aviso fica amarelo.
 */

/** O picote: a linha do rasgo, de cima a baixo, em % da tela. Sempre a mesma linha, pra o rasgo sair onde os furos estão. */
const LINHA = (() => {
  let s = 7; const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const pts: Array<[number, number]> = []; let x = 50;
  for (let y = 0; y <= 100; y += 2) { x = Math.max(46.5, Math.min(53.5, x + (r() - 0.5) * 1.6)); pts.push([x + (r() - 0.5) * 0.9, y]); }
  const linha = (dx: () => number) => pts.map(([px, py]) => `calc(${px.toFixed(2)}% + ${dx().toFixed(1)}px) ${py}%`).join(", ");
  return {
    pts,
    // a metade da esquerda passa 2px do rasgo: sem fresta entre as duas enquanto a folha está inteira
    esq: `polygon(0 0, ${linha(() => 2)}, 0 100%)`,
    dir: `polygon(100% 0, ${linha(() => 0)}, 100% 100%)`,
    // a fibra branca do papel rasgado, irregular, aparece na borda de cada metade
    fibraEsq: `polygon(0 0, ${linha(() => 3 + r() * 7)}, 0 100%)`,
    fibraDir: `polygon(100% 0, ${linha(() => -(3 + r() * 7))}, 100% 100%)`,
  };
})();
const FUROS = LINHA.pts.filter((_, k) => k % 2 === 0);

export function Espera({ erro, chegou, onRasgou }: { erro: string | null; chegou: boolean; onRasgou: () => void }) {
  const raiz = useRef<HTMLDivElement>(null);
  // a folha escura ocupa a tela que sobra embaixo da barra do app
  useLayoutEffect(() => {
    const el = raiz.current; if (!el) return;
    el.style.setProperty("--topo", `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
  }, []);

  const avisa = useRef(onRasgou);
  avisa.current = onRasgou;
  useEffect(() => {
    if (!chegou) return;
    const el = raiz.current;
    if (!el || reduzido()) { avisa.current(); return; }
    let vivo = true;
    const anims: Animation[] = [];
    const toca = (alvos: Element[], frames: Keyframe[], duration: number, easing: string) =>
      Promise.all(alvos.map((a) => { const an = a.animate(frames, { duration, easing, fill: "forwards" }); anims.push(an); return an.finished; }));
    const esq = [...el.querySelectorAll("[data-lado=esq]")], dir = [...el.querySelectorAll("[data-lado=dir]")];
    void (async () => {
      try {
        // a edição chegou: o texto sai antes do primeiro fio rasgar
        await toca([...el.querySelectorAll("[data-texto]")], [{ transform: "none" }, { transform: "translateY(-125%)" }], 160, "cubic-bezier(.5,0,.75,0)");
        if (!vivo) return;
        // o picote cede de cima pra baixo: as metades abrem pelo pé, e a fibra aparece na fenda
        el.dataset.rasgando = "";
        await Promise.all([
          toca(esq, [{ transform: "none" }, { transform: "rotate(-0.6deg)", offset: 0.45 }, { transform: "rotate(-1.3deg)" }], 180, "cubic-bezier(.2,.7,.3,1)"),
          toca(dir, [{ transform: "none" }, { transform: "rotate(0.6deg)", offset: 0.45 }, { transform: "rotate(1.3deg)" }], 180, "cubic-bezier(.2,.7,.3,1)"),
        ]);
        if (!vivo) return;
        await Promise.all([
          toca(esq, [{ transform: "rotate(-1.3deg)" }, { transform: "translate(-108%, 4%) rotate(-9deg)" }], 460, "cubic-bezier(.55,0,.35,1)"),
          toca(dir, [{ transform: "rotate(1.3deg)" }, { transform: "translate(108%, -3%) rotate(7deg)" }], 460, "cubic-bezier(.55,0,.35,1)"),
        ]);
      } catch { /* saiu da tela no meio do rasgo */ }
      if (vivo) avisa.current();
    })();
    return () => { vivo = false; anims.forEach((a) => a.cancel()); };
  }, [chegou]);

  const rotulo = erro ? "a gráfica parou. tenta abrir de novo" : "rodando a edição de hoje";
  return (
    <div ref={raiz} className={styles.espera} data-parou={erro ? true : undefined} data-chegou={chegou || undefined} role="status" aria-label={chegou ? "A edição de hoje chegou" : erro ?? "Rodando a edição de hoje"}>
      {(["esq", "dir"] as const).map((lado) => (
        <div key={lado} data-lado={lado} className={styles.metade} aria-hidden="true">
          <div className={styles.fibra} style={{ clipPath: lado === "esq" ? LINHA.fibraEsq : LINHA.fibraDir }} />
          <div className={styles.folha} style={{ clipPath: lado === "esq" ? LINHA.esq : LINHA.dir }}>
            {FUROS.map(([x, y], k) => <i key={k} className={styles.furo} style={{ left: `${x}%`, top: `${y}%`, animationDelay: `${(k * 0.05).toFixed(2)}s` }} />)}
            <div className={styles.textos}>
              <span className={styles.mascara}><span data-texto className={styles.marca}>O Clássico</span></span>
              <span className={styles.mascara}><span data-texto className={styles.rotulo}>{rotulo}</span></span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}
