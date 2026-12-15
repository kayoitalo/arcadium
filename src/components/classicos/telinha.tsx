"use client";

import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import type { AlbumMotion } from "@/modules/enrichment/domain/album-motion";
import { coverProxyUrl } from "@/lib/cover";
import styles from "./jornal.module.css";

const HLS_NATIVO = "application/vnd.apple.mpegurl";

/**
 * A telinha ao lado da manchete: a capa animada da Apple Music, que só
 * passa enquanto o disco está no ar. Parou de tocar, a imagem congela no
 * quadro em que estava e fica em preto e branco, fora do ar.
 *
 * O stream só é pedido na primeira vez que o disco toca; até lá, o quadro
 * parado da Apple. Sem HLS no navegador, ou com o stream falhando, a
 * telinha some: a manchete fica como era.
 */
export function Telinha({ motion, vivo, titulo }: { motion: AlbumMotion; vivo: boolean; titulo: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const figRef = useRef<HTMLElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const ligada = useRef(false);
  const [falhou, setFalhou] = useState(false);
  const [tocando, setTocando] = useState(false);
  const [naTela, setNaTela] = useState(true);
  const [abaAberta, setAbaAberta] = useState(true);
  const [quieto, setQuieto] = useState(false);

  // fora da tela, com a aba escondida ou com movimento reduzido, não roda
  useEffect(() => {
    const fig = figRef.current;
    const io = fig ? new IntersectionObserver(([e]) => setNaTela(e.isIntersecting)) : null;
    if (fig) io?.observe(fig);
    const aba = () => setAbaAberta(document.visibilityState === "visible");
    aba(); document.addEventListener("visibilitychange", aba);
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reduz = () => setQuieto(mq.matches);
    reduz(); mq.addEventListener("change", reduz);
    return () => { io?.disconnect(); document.removeEventListener("visibilitychange", aba); mq.removeEventListener("change", reduz); };
  }, []);

  // outro disco, outro stream
  useEffect(() => {
    ligada.current = false; setFalhou(false); setTocando(false);
    return () => { hlsRef.current?.destroy(); hlsRef.current = null; };
  }, [motion.video]);

  const deveTocar = vivo && naTela && abaAberta && !quieto && !falhou;

  useEffect(() => {
    const video = videoRef.current; if (!video) return;
    if (!deveTocar) { video.pause(); return; }
    let cancelado = false;
    const toca = () => { if (!cancelado) void video.play().catch(() => {}); };
    if (ligada.current) { toca(); return () => { cancelado = true; }; }
    ligada.current = true;
    if (video.canPlayType(HLS_NATIVO)) { video.src = motion.video; toca(); return () => { cancelado = true; }; }
    void import("hls.js").then(({ default: HlsJs }) => {
      // parou de tocar enquanto o hls.js chegava: liga o stream do mesmo jeito, só não dá play
      if (videoRef.current !== video) return;
      if (!HlsJs.isSupported()) { setFalhou(true); return; }
      const hls = new HlsJs({ capLevelToPlayerSize: true, maxBufferLength: 12, enableWorker: true });
      hls.on(HlsJs.Events.ERROR, (_e, data) => { if (data.fatal) { setFalhou(true); hls.destroy(); hlsRef.current = null; } });
      hls.loadSource(motion.video); hls.attachMedia(video); hlsRef.current = hls;
      toca();
    }).catch(() => setFalhou(true));
    return () => { cancelado = true; };
  }, [deveTocar, motion.video]);

  if (falhou) return null;
  const noAr = tocando && deveTocar;
  return (
    <figure ref={figRef} className={styles.telinha} data-parada={!noAr || undefined} aria-label={`Capa animada de ${titulo}${noAr ? ", no ar" : ", parada"}`}>
      <div className={styles.tela}>
        <video ref={videoRef} poster={coverProxyUrl(motion.poster) ?? undefined} muted loop playsInline preload="none" aria-hidden="true"
          onPlaying={() => setTocando(true)} onPause={() => setTocando(false)} onError={() => setFalhou(true)} />
      </div>
      <figcaption className={styles.caps}><span className={styles.sinal} data-ao={noAr || undefined}>{noAr ? "no ar" : "fora do ar"}</span><span>Apple Music</span></figcaption>
    </figure>
  );
}
