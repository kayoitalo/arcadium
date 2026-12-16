"use client";

import { useEffect } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useRouter } from "next/navigation";
import { Capa } from "./kit";
import styles from "./porta-sala.module.css";

/**
 * A passagem pra Sala de Escuta: a tinta escura sai do botão apertado e cobre
 * a página, a capa aparece no escuro e a sala abre por baixo.
 */
export function PortaSala({ de, capa, titulo, artista, href }: { de: DOMRect; capa: string | null; titulo: string; artista: string; href: string }) {
  const router = useRouter();
  const reduzido = useReducedMotion();
  useEffect(() => { router.prefetch(href); }, [router, href]);
  const cx = de.left + de.width / 2, cy = de.top + de.height / 2;
  return (
    <motion.div className={styles.porta} role="status" aria-label={`Entrando na Sala de Escuta: ${titulo}`}
      initial={reduzido ? { opacity: 0 } : { clipPath: `circle(0px at ${cx}px ${cy}px)` }}
      animate={reduzido ? { opacity: 1 } : { clipPath: `circle(150vmax at ${cx}px ${cy}px)` }}
      transition={{ type: "spring", stiffness: 60, damping: 18 }}>
      <motion.div className={styles.capa} initial={{ scale: 0.6, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 90, damping: 16, delay: 0.25 }} onAnimationComplete={() => router.push(href)}>
        <Capa src={capa} titulo={titulo} artista={artista} />
      </motion.div>
      <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", stiffness: 120, damping: 20, delay: 0.45 }}>
        <p>A Sala de Escuta</p>
        <h2>{titulo}</h2>
      </motion.div>
    </motion.div>
  );
}
