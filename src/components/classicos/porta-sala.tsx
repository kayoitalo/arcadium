"use client";

import { useEffect, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Capa } from "./kit";
import styles from "./porta-sala.module.css";

/**
 * A passagem pra Sala de Escuta: a tinta escura sai do botão apertado e cobre
 * a página, a capa aparece no escuro e se apaga, e a sala acende do mesmo
 * escuro (a Sala abre com a mesma tinta por cima, que se desfaz).
 */
export function PortaSala({ de, capa, titulo, artista, href }: { de: DOMRect; capa: string | null; titulo: string; artista: string; href: string }) {
  const router = useRouter();
  const reduzido = useReducedMotion();
  useEffect(() => { router.prefetch(href); }, [router, href]);
  const cx = de.left + de.width / 2, cy = de.top + de.height / 2;
  const [apaga, setApaga] = useState(false);
  useEffect(() => {
    if (!apaga) return;
    const t = window.setTimeout(() => router.push(href), reduzido ? 0 : 380);
    return () => window.clearTimeout(t);
  }, [apaga, router, href, reduzido]);
  return (
    <motion.div className={styles.porta} role="status" aria-label={`Entrando na Sala de Escuta: ${titulo}`}
      initial={reduzido ? { opacity: 0 } : { clipPath: `circle(0px at ${cx}px ${cy}px)` }}
      animate={reduzido ? { opacity: 1 } : { clipPath: `circle(150vmax at ${cx}px ${cy}px)` }}
      transition={{ type: "spring", stiffness: 60, damping: 18 }}>
      <motion.div className={styles.capa} initial={{ scale: 0.6, opacity: 0, rotate: -4 }} animate={apaga ? { scale: 1.04, opacity: 0, rotate: 0 } : { scale: 1, opacity: 1, rotate: 0 }}
        transition={apaga ? { duration: 0.38, ease: [0.4, 0, 1, 1] } : { type: "spring", stiffness: 90, damping: 16, delay: 0.25 }} onAnimationComplete={() => setApaga(true)}>
        <Capa src={capa} titulo={titulo} artista={artista} />
      </motion.div>
      <motion.div initial={{ y: 20, opacity: 0 }} animate={apaga ? { y: -6, opacity: 0 } : { y: 0, opacity: 1 }} transition={apaga ? { duration: 0.3 } : { type: "spring", stiffness: 120, damping: 20, delay: 0.45 }}>
        <p>A Sala de Escuta</p>
        <h2>{titulo}</h2>
      </motion.div>
    </motion.div>
  );
}
