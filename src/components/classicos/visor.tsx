"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useTransform, type MotionValue } from "framer-motion";
import type { ClassicsView, SpotifyConta } from "@/modules/classics/application/classics-view";
import type { ClassicTrack } from "@/modules/classics/domain/progress";
import { MOLA, Relogio, dois, mmss } from "./kit";
import { PLAY_TEXTO, pedeAoSpotify } from "./no-spotify";
import styles from "./visor.module.css";

type Disco = NonNullable<ClassicsView["today"]["spotify"]>;

/**
 * O visor: preto e creme, no lugar do player verde. Diz o que está no ar e
 * quanto falta, e com o Spotify ligado toca, para e pula daqui mesmo. O
 * player oficial só abre quando a pessoa pede.
 */
export function Visor({ tracks, index, tocando, pos, disco, conta, slot, leitura, peloSpotify, busca, onCutuca }: {
  tracks: ClassicTrack[]; index: number; tocando: boolean; pos: MotionValue<number>; disco: Disco | null; conta: SpotifyConta; slot: number; leitura: boolean;
  /** O que está no ar veio do Spotify (com a posição exata), e não do histórico. */
  peloSpotify: boolean;
  /** O endereço da busca no Spotify, pra quando o disco não foi achado no catálogo. */
  busca: string;
  onCutuca: () => void;
}) {
  const [embed, setEmbed] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [guardado, setGuardado] = useState(disco?.saved ?? null);
  useEffect(() => { setGuardado(disco?.saved ?? null); }, [disco?.saved]);
  // o que a pessoa acabou de pedir vale até o Spotify confirmar
  const [pedido, setPedido] = useState<{ tocando: boolean; index: number } | null>(null);
  useEffect(() => { setPedido(null); }, [tocando, index]);
  const cutuca = useRef(0);
  useEffect(() => () => window.clearTimeout(cutuca.current), []);

  const i = Math.max(0, Math.min(tracks.length - 1, pedido?.index ?? index));
  const f = tracks[i];
  const noAr = pedido?.tocando ?? tocando;
  const controla = Boolean(disco) && conta === "conta" && !leitura;
  const id = disco?.uri.split(":").pop() ?? "";
  const escala = useTransform(pos, (v) => (f && !pedido ? Math.min(1, v / Math.max(1, f.durationSec)) : 0));

  const pede = async (acao: "tocar" | "parar", faixa = i) => {
    if (ocupado) return;
    setOcupado(true); setAviso(null);
    const resposta = await pedeAoSpotify(acao === "parar" ? { action: "PAUSE" } : { action: "PLAY", slot, position: faixa });
    setOcupado(false);
    const outcome = resposta?.outcome ?? "erro";
    if (outcome === "tocando" || outcome === "pausado") {
      setPedido({ tocando: outcome === "tocando", index: faixa });
      // o Spotify leva um instante pra contar o que mudou: aí a folha pergunta de novo
      window.clearTimeout(cutuca.current); cutuca.current = window.setTimeout(onCutuca, 1400);
    } else setAviso(PLAY_TEXTO[outcome] ?? PLAY_TEXTO.erro);
  };
  const guardar = async () => {
    setOcupado(true); setAviso(null);
    const resposta = await pedeAoSpotify({ action: "SAVE", slot });
    setOcupado(false);
    if (resposta?.saved) setGuardado(true); else setAviso("não deu pra guardar agora");
  };

  if (!f) return null;
  const sup = leitura ? "do arquivo" : noAr ? (peloSpotify || pedido ? "no ar pelo Spotify" : "no ar") : i > 0 ? "a próxima" : "pra começar";
  return (
    <div className={styles.visor}>
      <div className={styles.linha}>
        {controla ? (
          <div className={styles.ctl}>
            <button type="button" aria-label="Faixa anterior" disabled={ocupado || i === 0} onClick={() => void pede("tocar", i - 1)}><svg viewBox="0 0 24 24"><path d="M6 5v14M19 6 9 12l10 6Z" /></svg></button>
            <button type="button" className={styles.play} aria-label={noAr ? "Parar" : `Tocar a faixa ${i + 1}`} disabled={ocupado} onClick={() => void pede(noAr ? "parar" : "tocar")}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.svg key={noAr ? "pa" : "pl"} viewBox="0 0 24 24" initial={{ scale: 0.4, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0, rotate: 40 }} transition={MOLA}>
                  {noAr ? <path d="M8 5v14M16 5v14" /> : <path d="M7 5 19 12 7 19Z" />}
                </motion.svg>
              </AnimatePresence>
            </button>
            <button type="button" aria-label="Próxima faixa" disabled={ocupado || i >= tracks.length - 1} onClick={() => void pede("tocar", i + 1)}><svg viewBox="0 0 24 24"><path d="M18 5v14M5 6l10 6-10 6Z" /></svg></button>
          </div>
        ) : disco && id ? (
          <div className={styles.ctl}>
            <button type="button" className={styles.play} aria-label={embed ? "Fechar o player do Spotify" : "Ouvir aqui no player do Spotify"} aria-expanded={embed} onClick={() => setEmbed((e) => !e)}>
              <svg viewBox="0 0 24 24">{embed ? <path d="M7 7l10 10M17 7 7 17" /> : <path d="M7 5 19 12 7 19Z" />}</svg>
            </button>
          </div>
        ) : <span className={styles.semCtl} aria-hidden="true" />}
        <div className={styles.txt}>
          <span className={styles.sup}><span>{sup}</span><span>&nbsp;· faixa {dois(i + 1)} de {tracks.length}</span></span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.b key={`${i}${f.name}`} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} transition={MOLA}>{f.name}</motion.b>
          </AnimatePresence>
        </div>
        <span className={styles.t}>{noAr && !pedido ? <Relogio valor={pos} /> : "0:00"} <i>de {mmss(f.durationSec)}</i></span>
      </div>
      <div className={styles.barra} data-ao={noAr || undefined}><motion.i style={{ scaleX: escala }} /></div>
      {(disco || !leitura || aviso) && (
        <div className={styles.pe}>
          {disco && id && controla && <button type="button" className={styles.fio} aria-expanded={embed} onClick={() => setEmbed((e) => !e)}>{embed ? "recolher o player do Spotify" : "trocar de faixa no player do Spotify"}</button>}
          {disco && controla && (guardado ? <span className={styles.feito}>✓ na tua biblioteca</span> : <button type="button" className={styles.fio} disabled={ocupado} onClick={() => void guardar()}>guardar no Spotify</button>)}
          {disco && <a className={styles.fio} href={disco.url} target="_blank" rel="noreferrer">abrir no Spotify</a>}
          {!disco && !leitura && <a className={styles.fio} href={busca} target="_blank" rel="noreferrer">procurar no Spotify</a>}
          {aviso && <span className={styles.aviso} role="status">{aviso}</span>}
        </div>
      )}
      {!leitura && disco && conta === "reconectar" && <p className={styles.aviso}>Teu Spotify é de antes do Clássico. <Link href="/settings">Reconecta nos ajustes</Link> pra ele contar o disco e tocar daqui.</p>}
      <AnimatePresence initial={false}>
        {embed && id && (
          <motion.div className={styles.embed} initial={{ height: 0, opacity: 0 }} animate={{ height: 152, opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={MOLA}>
            <iframe title={`Player do Spotify: ${disco?.url ?? ""}`} src={`https://open.spotify.com/embed/album/${encodeURIComponent(id)}`} height={152}
              allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
