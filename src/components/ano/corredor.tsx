"use client";

import { motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "framer-motion";
import { useCallback, useEffect, useRef, type CSSProperties, type PointerEvent, type Ref } from "react";
import { Capa } from "@/components/amigo/fala";
import { useCoverTint } from "@/components/amigo/use-cover-tint";
import { MOLA } from "@/components/classicos/kit";
import { doorWords, type YearDoor } from "@/modules/statistics/domain/year-chapters";
import styles from "./corredor.module.css";

/** Quanto separa um mês do outro no fundo do corredor, e quanto o dedo arrasta pra passar de um. */
const PASSO = 420, ARRASTO = 170;

/**
 * O ano como um corredor: a capa de cada mês numa parede, uma de cada lado, e
 * quem lê anda por ele. A luz é da cor do disco do mês. Anda no controle, nas
 * setas, arrastando ou tocando na próxima porta; no fim, a seta segue pro
 * capítulo seguinte.
 */
export function Corredor({ year, doors, at, onWalk, headlineRef, reduced }: {
  year: string; doors: YearDoor[]; at: number; onWalk: (next: number) => void; headlineRef: Ref<HTMLHeadingElement>; reduced: boolean;
}) {
  const door = doors[at], words = doorWords(door), last = doors.length - 1;
  const alvo = useMotionValue(at), mouse = useMotionValue(0.5);
  const andando = useSpring(alvo, { stiffness: MOLA.stiffness * 0.4, damping: MOLA.damping * 1.1 }), z = reduced ? alvo : andando;
  const giro = useTransform(useSpring(mouse, { stiffness: 60, damping: 18 }), [0, 1], [6, -6]);
  const fundo = useTransform(z, (value) => value * PASSO - 230);
  const transform = useMotionTemplate`rotateY(${giro}deg) translateZ(${fundo}px)`;
  const tint = useCoverTint(door.coverUrl) ?? "110 104 92";

  useEffect(() => alvo.set(at), [alvo, at]);

  const ir = useCallback((next: number) => onWalk(Math.max(0, Math.min(last, next))), [last, onWalk]);

  // as setas andam no corredor antes de virar o capítulo: aqui primeiro, lá depois
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable='true']")) return;
      const passo = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
      if (!passo || at + passo < 0 || at + passo > last) return;
      event.preventDefault();
      ir(at + passo);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [at, ir, last]);

  // o dedo puxa o corredor junto; solto, ele assenta na porta mais perto
  const puxando = useRef<{ x: number; andou: boolean } | null>(null);
  const move = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    if (event.pointerType === "mouse" && !reduced) mouse.set((event.clientX - box.left) / box.width);
    if (!puxando.current) return;
    const dx = puxando.current.x - event.clientX;
    if (Math.abs(dx) > 8) puxando.current.andou = true;
    if (puxando.current.andou && !reduced) alvo.set(Math.max(-0.2, Math.min(last + 0.2, at + dx / ARRASTO)));
  };
  const solta = (event: PointerEvent<HTMLElement>) => {
    const inicio = puxando.current;
    puxando.current = null;
    if (!inicio?.andou) return;
    const dx = inicio.x - event.clientX;
    const next = Math.max(0, Math.min(last, at + (Math.abs(dx) > 40 ? Math.sign(dx) * Math.max(1, Math.round(Math.abs(dx) / ARRASTO)) : 0)));
    alvo.set(next);
    ir(next);
  };

  return (
    <div className={styles.corredor} style={{ "--luz": tint } as CSSProperties}
      onPointerDown={(event) => { if (!(event.target instanceof HTMLInputElement)) puxando.current = { x: event.clientX, andou: false }; }}
      onPointerMove={move} onPointerUp={solta}
      onPointerCancel={() => { puxando.current = null; alvo.set(at); }}
      onPointerLeave={(event) => { mouse.set(0.5); if (puxando.current) solta(event); }}>
      <motion.div className={styles.clarao} aria-hidden="true" initial={false} animate={{ backgroundColor: `rgb(${tint.split(" ").join(", ")})` }} transition={reduced ? { duration: 0 } : MOLA} />
      <div className={styles.tunel}>
        <motion.div className={styles.trilho} style={{ transform }}>
          {doors.map((item, index) => <Porta key={item.month} door={item} index={index} at={at} onOpen={() => ir(index)} />)}
        </motion.div>
      </div>
      <motion.div key={door.month} className={styles.placar} initial={reduced ? false : { scale: 0.9 }} animate={{ scale: 1 }} transition={MOLA}>
        <p className={styles.mes}>{words.month} de {year}</p>
        <h1 ref={headlineRef} tabIndex={-1}>{words.headline}</h1>
        <p>{words.narrative}</p>
      </motion.div>
      <input className={styles.passo} type="range" min={0} max={last} value={at} aria-label="Andar pelos meses" aria-valuetext={words.month} onChange={(event) => ir(Number(event.target.value))} />
    </div>
  );
}

function Porta({ door, index, at, onOpen }: { door: YearDoor; index: number; at: number; onOpen: () => void }) {
  const tint = useCoverTint(door.coverUrl) ?? "110 104 92", lado = index % 2 ? 1 : -1, { month } = doorWords(door);
  return (
    <button type="button" className={styles.porta} tabIndex={-1} aria-hidden="true" onClick={onOpen}
      style={{ "--luz": tint, transform: `translate(-50%, -50%) translateX(${46 * lado}cqw) translateZ(${-index * PASSO}px) rotateY(${-52 * lado}deg)`,
        opacity: index < at ? 0 : 1 - (index - at) * 0.08, pointerEvents: index < at ? "none" : "auto" } as CSSProperties}>
      <Capa cover={{ url: door.coverUrl, title: door.title, artist: door.artist }} className={styles.capa} eager />
      <b>{month}</b>
    </button>
  );
}
