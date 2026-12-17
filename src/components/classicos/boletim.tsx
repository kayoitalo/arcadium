"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, useTransform, type MotionValue } from "framer-motion";
import type { BreakKind, ClassicTrack } from "@/modules/classics/domain/progress";
import { MOLA, Roda, dois, mmss } from "./kit";
import styles from "./boletim.module.css";

/**
 * O boletim das faixas: cada uma abre a nota do amigo num clique, a que toca
 * fica aberta com a linha de progresso embaixo, e as quebras ficam riscadas
 * em vermelho na linha da faixa onde a ordem se perdeu. O intervalo (parou e
 * voltou na seguinte) é só um sinal de pausa, calmo, no fim da faixa. A faixa citada na
 * matéria (`citada`) abre sozinha e ganha a roda da caneta.
 */
export function Boletim({ titulo, tracks, notas, tres, ouvidas, noAr, pos, quebras, intervalos = [], citada }: {
  titulo: string; tracks: ClassicTrack[]; notas: Map<number, string>; tres: Set<number>; ouvidas: Set<number>; noAr: number; pos: MotionValue<number>;
  quebras: Array<{ at: number; kind: BreakKind }>; intervalos?: Array<{ at: number }>; citada: number | null;
}) {
  const [abertas, setAbertas] = useState<Set<number>>(() => new Set());
  const alterna = (i: number) => setAbertas((a) => { const n = new Set(a); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  // a citada abre e fica aberta: a caneta pode ter levado o olho até ela
  useEffect(() => { if (citada !== null) setAbertas((a) => (a.has(citada) ? a : new Set(a).add(citada))); }, [citada]);
  // onde cada quebra risca: a pausa, no fim da faixa em que a escuta parou; a fora de ordem, no começo da que entrou
  const riscos = new Map<number, number[]>();
  for (const q of quebras) {
    const [faixa, ponto] = q.kind === "pausa" && q.at > 0 ? [q.at - 1, 0.985] : [q.at, 0.015];
    riscos.set(faixa, [...(riscos.get(faixa) ?? []), ponto]);
  }
  // o intervalo: a escuta parou no fim desta faixa e voltou na seguinte
  const pausas = new Set(intervalos.filter((v) => v.at > 0).map((v) => v.at - 1));
  return (
    <ol className={styles.boletim} aria-label={`Faixas de ${titulo}`}>
      {tracks.map((t, i) => {
        const ao = noAr === i, ok = ouvidas.has(i), aberta = ao || abertas.has(i), nota = notas.get(i), marcas = riscos.get(i) ?? [], pausou = pausas.has(i);
        return (
          <motion.li key={`${i}${t.name}`} layout="position" transition={MOLA} className={styles.fx} data-ao={ao || undefined} data-ok={ok || undefined} data-aberta={aberta || undefined} data-citada={citada === i || undefined}>
            <button type="button" className={styles.cab} aria-expanded={nota ? aberta : undefined} disabled={!nota || ao} onClick={() => alterna(i)}>
              <span className={styles.n}>{dois(i + 1)}</span>
              <span className={styles.t}>
                <b data-faixa={i}>{ao && <Marcador />}<span>{t.name}</span><Roda semente={`cita:${i}`} ativo={citada === i} folga={6} espessura={2.4} atraso={0.1} /></b>
                {tres.has(i) && <em>não perde</em>}
              </span>
              <span className={styles.d}>{ao ? <span className={styles.s}>no ar</span> : ok ? <span className={styles.s} role="img" aria-label="ouvida">✓</span> : null}{mmss(t.durationSec)}</span>
            </button>
            <AnimatePresence initial={false}>
              {aberta && nota && (
                <motion.div className={styles.nota} initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={MOLA}>
                  <p>{nota}</p>
                </motion.div>
              )}
            </AnimatePresence>
            {(ao || ok || marcas.length > 0 || pausou) && (
              <i className={styles.linha} aria-hidden="true">
                {ao ? <Progresso pos={pos} d={t.durationSec} /> : ok && <i className={styles.cheia} />}
                {marcas.map((ponto, k) => <Risco key={k} ponto={ponto} />)}
                {pausou && <Pausa />}
              </i>
            )}
            {pausou && <span className={styles.so}>a escuta parou aqui e voltou na seguinte</span>}
            {marcas.length > 0 && <span className={styles.so}>{marcas.length === 1 ? "uma quebra nesta faixa" : `${marcas.length} quebras nesta faixa`}</span>}
          </motion.li>
        );
      })}
    </ol>
  );
}

/** O grifo amarelo no nome da que toca, passado à mão. */
function Marcador() {
  const reduzido = useReducedMotion();
  return (
    <svg className={styles.marcador} viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true">
      <motion.path d="M4 12 C 40 8, 80 14, 120 10 S 176 13, 196 9" stroke="#f3d31b" strokeWidth="15" strokeLinecap="round" fill="none"
        initial={reduzido ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1] }} />
    </svg>
  );
}

function Progresso({ pos, d }: { pos: MotionValue<number>; d: number }) {
  const s = useTransform(pos, (v) => Math.min(1, v / Math.max(1, d)));
  return <motion.i className={styles.cheia} style={{ scaleX: s }} />;
}

/** O intervalo: duas barrinhas de pausa no fim da faixa, na tinta da folha, sem alarde. */
function Pausa() {
  return (
    <motion.svg className={styles.pausa} viewBox="0 0 8 10" initial={{ scaleY: 0, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 300, damping: 22 }} aria-hidden="true">
      <path d="M2 1 L2.2 9 M6 1.2 L5.9 8.8" />
    </motion.svg>
  );
}

/** A quebra: um risco vermelho em zigue-zague, que bate na linha com mola. */
function Risco({ ponto }: { ponto: number }) {
  return (
    <motion.svg className={styles.risco} style={{ left: `${ponto * 100}%` }} viewBox="0 0 10 12"
      initial={{ scaleY: 0, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 16 }}>
      <path d="M5 0 L8.5 4 L1.5 8 L5 12" />
    </motion.svg>
  );
}
