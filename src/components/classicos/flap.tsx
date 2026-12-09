"use client";

import { useEffect, useRef } from "react";
import styles from "./jornal.module.css";

const DIG = "0123456789";

/** Plaquinha de aeroporto: cada casa gira uns números antes de assentar no valor. */
export function Flap({ value, size, delay = 0, label }: { value: string; size: number; delay?: number; label?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const alvo = useRef<string[]>(Array(size).fill(" "));
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const cells = [...el.children] as HTMLSpanElement[];
    const next = value.padStart(size).slice(-size).split("");
    const reduz = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const giros = next.map((c, i) => (c === alvo.current[i] ? 0 : reduz ? 1 : 3 + delay + i + Math.floor(Math.random() * 4)));
    alvo.current = next;
    const timer = window.setInterval(() => {
      let vivo = false;
      cells.forEach((s, i) => {
        if (giros[i] <= 0) return;
        giros[i]--; vivo = true;
        s.textContent = giros[i] === 0 ? next[i] : DIG[(Math.random() * 10) | 0];
        if (!reduz) s.animate([{ transform: "scaleY(1)" }, { transform: "scaleY(.2)" }, { transform: "scaleY(1)" }], { duration: 80 });
      });
      if (!vivo) window.clearInterval(timer);
    }, 55);
    // trocou no meio do giro: a casa assenta no valor de agora antes do próximo
    return () => { window.clearInterval(timer); cells.forEach((s, i) => { s.textContent = next[i]; }); };
  }, [value, size, delay]);
  return <span ref={ref} className={styles.flap} role="img" aria-label={label ?? value.trim()}>{Array.from({ length: size }, (_, i) => <span key={i}> </span>)}</span>;
}
