"use client";

import { useEffect, useState, type RefObject } from "react";
import { useAnimationControls, useMotionValue, useSpring, useTransform } from "framer-motion";
import { reduzido } from "./kit";

/*
 * A folha como papel em cima da mesa: o vinco da dobra, a luz da mesa que
 * anda com o mouse por cima do papel e, ao trocar de edição, a de cima puxada
 * pro lado, com a de baixo já inteira embaixo dela.
 */

/** Onde fica a dobra: na altura da primeira tela, pra o que está acima dela ser a primeira coisa que se lê. Medida uma vez: o papel não muda de dobra se a janela muda. */
const medeDobra = () => (typeof window === "undefined" ? 620 : Math.round(Math.min(760, Math.max(420, window.innerHeight * 0.7))));

/** A sombra da folha deitada (igual à do CSS) e a da folha levantada, mais longe da mesa. */
const SOMBRA = "0 2px 0 rgba(0, 0, 0, .4), 0 40px 90px rgba(0, 0, 0, .6)";
const SOMBRA_NO_AR = "0 2px 0 rgba(0, 0, 0, 0), 0 60px 90px rgba(0, 0, 0, .42)";

export function usePapel(folhaRef: RefObject<HTMLElement | null>) {
  const [dobra] = useState(medeDobra);
  const folhaCtl = useAnimationControls();

  // ── a luz da mesa: segue o mouse com mola, e fica no lugar da tela quando a página rola ──
  const px = useMotionValue(0), py = useMotionValue(0);
  const sx = useSpring(px, { stiffness: 60, damping: 20, mass: 1 }), sy = useSpring(py, { stiffness: 60, damping: 20, mass: 1 });
  const ox = useMotionValue(0), oy = useMotionValue(0);
  const luzX = useTransform(() => sx.get() - ox.get());
  const luzY = useTransform(() => sy.get() - oy.get());
  useEffect(() => {
    const folha = folhaRef.current; if (!folha) return;
    let raf = 0;
    const mede = () => { raf = 0; const r = folha.getBoundingClientRect(); ox.set(r.left); oy.set(r.top); };
    const pede = () => { if (!raf) raf = requestAnimationFrame(mede); };
    // a lâmpada fica em cima, à esquerda: o canto que se lê primeiro
    px.jump(window.innerWidth * 0.3); py.jump(window.innerHeight * 0.18);
    sx.jump(px.get()); sy.jump(py.get());
    mede();
    // no toque e com menos movimento, a luz fica parada
    const segue = !reduzido() && window.matchMedia("(pointer: fine)").matches;
    const move = (e: PointerEvent) => { px.set(e.clientX); py.set(e.clientY); };
    if (segue) window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("scroll", pede, { passive: true });
    window.addEventListener("resize", pede);
    const ro = new ResizeObserver(pede); ro.observe(folha);
    return () => {
      cancelAnimationFrame(raf); ro.disconnect();
      window.removeEventListener("pointermove", move); window.removeEventListener("scroll", pede); window.removeEventListener("resize", pede);
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    dobra, folhaCtl, luzX, luzY,
    /**
     * Puxar a de cima: um tranco curto pra soltar do monte, e ela sai pro lado,
     * levantada e torta. A de baixo já está inteira; nada esmaece.
     */
    sai: {
      x: ["0%", "-1.5%", "-114%"], y: [0, -12, -40], rotate: [0, -1, -8], scale: [1, 1.01, 1.01], boxShadow: [SOMBRA, SOMBRA_NO_AR, SOMBRA_NO_AR],
      transition: { duration: 0.4, times: [0, 0.24, 1], ease: [0.55, 0, 0.75, 0.35] as const },
    },
  };
}
