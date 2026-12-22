"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, useMotionTemplate, useMotionValue, useSpring, useTransform } from "framer-motion";
import { Capa, Manga, Roda, Vinil, molaPesada } from "./kit";
import styles from "./capa-estudio.module.css";

/**
 * A foto da primeira página: a capa num estúdio, com o vinil saindo dela.
 * A retícula some conforme tu ouve (`q`, de 0 a 1); a luz do estúdio segue
 * o mouse devagar, como refletor que alguém ajeita; o vinil sai sozinho
 * quando toca e volta quando para, e a mão pode puxar ou empurrar.
 * Recortada (`recortada`), a capa saiu do papel pra Sala: fica o buraco no lugar dela.
 */
export function CapaEstudio({ capa, titulo, artista, rotulo, vivo, q, virada, verso, selo, festa, semente, recortada = false }: {
  capa: string | null; titulo: string; artista: string; rotulo: string; vivo: boolean; q: number; virada: boolean; verso: ReactNode; selo: string | null; /** Fechou inteiro e na ordem: a roda amarela em volta da capa. */ festa: boolean; semente: string; recortada?: boolean;
}) {
  const cena = useRef<HTMLDivElement>(null);
  const [larg, setLarg] = useState(0);
  useLayoutEffect(() => {
    const el = cena.current; if (!el) return;
    setLarg(el.offsetWidth);
    const ro = new ResizeObserver(() => setLarg(el.offsetWidth)); ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const lx = useMotionValue(0.36), ly = useMotionValue(0.42);
  const slx = useSpring(lx, { stiffness: 40, damping: 16 }), sly = useSpring(ly, { stiffness: 40, damping: 16 });
  const px = useTransform(slx, (v) => `${v * 100}%`), py = useTransform(sly, (v) => `${v * 100}%`);
  const holofote = useMotionTemplate`radial-gradient(58% 68% at ${px} ${py}, rgba(255,250,240,.46), rgba(255,250,240,0) 70%)`;
  const brilhoVinil = useTransform(slx, [0.2, 0.65], [0, 1]);

  // o vinil: fora quando toca, dentro quando para; a mão decide até a próxima troca
  const x = useMotionValue(0);
  const [fora, setFora] = useState(vivo);
  useEffect(() => { setFora(vivo); }, [vivo]);
  useEffect(() => {
    if (!larg) return;
    const ctl = animate(x, larg * (virada ? 0.04 : fora ? 0.46 : 0.1), molaPesada(0.5));
    return () => ctl.stop();
  }, [fora, virada, larg, x]);

  // a retícula: meia tinta no começo, nítida no fim
  const tinta = useSpring(0.5 - 0.5 * q, { stiffness: 30, damping: 20 });
  useEffect(() => { tinta.set(Math.max(0, 0.5 - 0.5 * q)); }, [q, tinta]);

  return (
    <div className={styles.estudio}
      onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); lx.set(0.2 + ((e.clientX - r.left) / r.width) * 0.45); ly.set(0.25 + ((e.clientY - r.top) / r.height) * 0.35); }}
      onPointerLeave={() => { lx.set(0.36); ly.set(0.42); }}>
      <motion.div className={styles.luz} style={{ background: holofote }} />
      <div className={styles.cena} ref={cena}>
        <motion.div className={styles.trilho} style={{ x }} drag="x" dragConstraints={{ left: larg * 0.02, right: larg * 0.62 }} dragElastic={0.08} dragMomentum={false}
          onDragEnd={() => setFora(x.get() > larg * 0.26)} whileTap={{ cursor: "grabbing" }}>
          <Vinil tocando={vivo && fora} rotulo={rotulo} titulo={titulo} selo={selo} luzX={brilhoVinil} />
        </motion.div>
        <div className={styles.manga} data-arte data-recortada={recortada || undefined}>
          <Manga frente={<Capa src={capa} titulo={titulo} artista={artista} />} virada={virada} verso={verso} vivo={vivo} forca={0.45} alt={`Capa de ${titulo}, de ${artista}`} />
          <Roda semente={`capa:${semente}`} ativo={festa} folga={10} espessura={3} atraso={1.4} cor="#f3d31b" />
        </div>
        {recortada && <i className={styles.buraco} />}
        <motion.div className={styles.reticula} data-reticula style={{ opacity: tinta }} aria-hidden="true" />
      </div>
    </div>
  );
}
