"use client";

import { useEffect, useRef } from "react";

/**
 * O número do letreiro: algarismo condensado que corre até o valor novo
 * (do zero, na primeira vez; de `de`, se vier: a folha que já estava pronta embaixo
 * da outra mostra o número parado). Sem animação quando a pessoa pede menos movimento.
 */
export function Conta({ value, className, de = 0 }: { value: number; className?: string; de?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const antes = useRef(de);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const de = antes.current, para = value; antes.current = value;
    if (de === para || window.matchMedia("(prefers-reduced-motion: reduce)").matches) { el.textContent = String(para); return; }
    let raf = 0; const t0 = performance.now(), dur = Math.min(1100, 420 + Math.abs(para - de) * 40);
    const passo = (now: number) => {
      const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = String(Math.round(de + (para - de) * e));
      if (p < 1) raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => { cancelAnimationFrame(raf); el.textContent = String(para); };
  }, [value]);
  return <span ref={ref} className={className} aria-hidden="true">{de}</span>;
}
