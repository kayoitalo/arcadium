"use client";

import { useEffect, useState, type RefObject } from "react";
import { animate, useAnimationControls, useMotionValue, useSpring, useTransform } from "framer-motion";
import { reduzido } from "./kit";

/*
 * A folha como papel em cima da mesa: chega dobrada ao meio, cai, e a metade
 * de baixo abre na dobra; ao trocar de edição, a de cima sai e a de baixo
 * fica; e a luz da mesa anda com o mouse por cima do papel.
 */

/** A sombra da folha deitada (igual à do CSS) e a da folha ainda no ar, mais longe da mesa. */
const SOMBRA = "0 2px 0 rgba(0, 0, 0, .4), 0 40px 90px rgba(0, 0, 0, .6)";
const SOMBRA_NOITE = "0 0 0 1px rgba(255, 255, 255, .06), 0 40px 90px rgba(0, 0, 0, .6)";
const SOMBRA_NO_AR = "0 2px 0 rgba(0, 0, 0, 0), 0 90px 150px rgba(0, 0, 0, .4)";

/** Onde fica a dobra: na altura da primeira tela, pra o que está acima dela ser a primeira coisa que se lê. Medida uma vez: o papel não muda de dobra se a janela muda. */
const medeDobra = () => (typeof window === "undefined" ? 620 : Math.round(Math.min(760, Math.max(420, window.innerHeight * 0.7))));

export function usePapel(folhaRef: RefObject<HTMLElement | null>, chegaPedida: boolean, noite: boolean) {
  // só a primeira folha da visita chega; com menos movimento, ela já está na mesa
  const [chega] = useState(() => chegaPedida && !reduzido());
  const [dobra] = useState(medeDobra);
  // dobrada: a metade de baixo ainda está atrás; aba: a metade que abre ainda está na tela
  const [dobrada, setDobrada] = useState(chega);
  const [aba, setAba] = useState(chega);
  // assentada: a folha parou na mesa. Quem mede o papel (a caneta) mede de novo aqui
  const [assentou, setAssentou] = useState(!chega);
  const folhaCtl = useAnimationControls();

  // a aba gira na dobra: -90° é de lado, entrando na mesa; 0° é deitada. Escurece enquanto está inclinada, longe da luz
  const abaGiro = useMotionValue(-90), abaVisivel = useMotionValue(1);
  const abaSombra = useTransform(abaGiro, [-90, -30, 0], [0.5, 0.2, 0]);

  useEffect(() => {
    if (!chega) return;
    let vivo = true;
    void folhaCtl.start({ y: 0, scale: 1, rotate: 0, boxShadow: noite ? SOMBRA_NOITE : SOMBRA, transition: { type: "spring", stiffness: 190, damping: 23, mass: 1.1 } })
      // assentada, a sombra volta pro CSS: a edição da noite troca a sombra sem ficar presa na do dia
      .then(() => { if (!vivo) return; if (folhaRef.current) folhaRef.current.style.boxShadow = ""; setAssentou(true); });
    // quase deitada, a página de verdade aparece por baixo da aba, que some
    let abriu = false;
    const para = abaGiro.on("change", (v) => {
      if (abriu || v < -5) return;
      abriu = true; setDobrada(false);
      void animate(abaVisivel, 0, { duration: 0.34, ease: "easeOut", onComplete: () => { if (vivo) setAba(false); } });
    });
    const giro = animate(abaGiro, 0, { type: "spring", stiffness: 110, damping: 13, mass: 1, delay: 0.26 });
    return () => { vivo = false; para(); giro.stop(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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
    chega, dobra, dobrada, aba, assentou, folhaCtl, abaGiro, abaVisivel, abaSombra, luzX, luzY,
    /** De onde a folha cai: um pouco acima da mesa, mais perto de quem lê, torta. */
    antes: { y: -18, scale: 1.022, rotate: -0.5, boxShadow: SOMBRA_NO_AR },
    /** A folha de cima saindo: levanta, vai pro canto e some, mostrando a de baixo. */
    sai: { x: -80, y: -36, rotate: -2.6, scale: 1.02, opacity: 0, transition: { duration: 0.46, ease: [0.5, 0, 0.78, 0.4] as const } },
  };
}
