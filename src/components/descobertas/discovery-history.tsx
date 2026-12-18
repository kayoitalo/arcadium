"use client";
import { motion, useReducedMotion } from "framer-motion";
import type { DiscoveryContext, DiscoveryIntent } from "@/modules/recommendations/domain/discovery-intent";
import { intentionLabel } from "./discovery-view";
import styles from "./descobertas.module.css";
import { GLIDE, TEMPO } from "@/lib/motion";

export interface JourneySession {
  sessionId: string; createdAt: string; currentRank: number | null; total: number;
  intent: DiscoveryIntent | null;
  journey: (DiscoveryContext["journey"] & { rootSessionId: string }) | null;
  firstTrack: { artistName: string; trackName: string } | null;
}
export function groupJourneys(sessions: JourneySession[]) {
  const groups = new Map<string, JourneySession[]>();
  for (const session of sessions) {
    const root = session.journey?.rootSessionId ?? session.sessionId;
    groups.set(root, [...(groups.get(root) ?? []), session]);
  }
  return [...groups].map(([root, steps]) => ({ root,
    steps: steps.slice().sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.sessionId.localeCompare(b.sessionId)) }));
}

export function DiscoveryJourneyList({ sessions, currentSessionId, currentRank, busy, onResume, animateEntrance = false }: {
  sessions: JourneySession[]; currentSessionId: string | null; currentRank?: number; busy: boolean; onResume: (sessionId: string) => void;
  animateEntrance?: boolean;
}) {
  const reduced = Boolean(useReducedMotion());
  return <>{groupJourneys(sessions).map(({ root, steps }, index) => <motion.section key={root} className={styles.journeyGroup}
    initial={animateEntrance && !reduced ? { opacity: 0 } : false} animate={{ opacity: 1 }}
    transition={{ duration: reduced ? 0 : TEMPO.rapido, ease: GLIDE, delay: reduced ? 0 : Math.min(index, 3) * 0.025 }}>
    <h2>{steps.some((step) => step.sessionId === root) ? "Um caminho teu" : "Trecho recente de um caminho"}</h2>
    <ol>{steps.map((step) => {
      const active = currentSessionId === step.sessionId;
      const rank = active && currentRank != null ? currentRank : step.currentRank;
      return <li key={step.sessionId} aria-current={active ? "step" : undefined}>
      <div><strong>{intentionLabel(step.intent)}</strong>
        <p>{step.journey?.anchor ? `A partir de “${step.journey.anchor.trackName}”, de ${step.journey.anchor.artistName}`
          : step.firstTrack ? `${step.firstTrack.trackName} · ${step.firstTrack.artistName}` : "Esta busca ficou sem indicações."}</p>
        <small>{new Date(step.createdAt).toLocaleDateString("pt-BR")} · {step.total} indicações
          {rank != null && rank <= step.total ? ` · posição ${rank}` : rank != null && step.total > 0 ? " · chegou ao fim" : ""}
          {active && <span className={styles.currentPath}> · você está aqui</span>}</small>
      </div>
      <button className={styles.textButton} disabled={busy} onClick={() => onResume(step.sessionId)}>
        {active ? "continuar →" : "retomar →"}
      </button>
    </li>; })}</ol>
  </motion.section>)}</>;
}
