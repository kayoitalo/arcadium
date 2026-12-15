"use client";

import { useEffect, useRef, useState } from "react";
import { privateFetch } from "@/lib/http/private-fetch";
import type { ClassicsView, SpotifyConta } from "@/modules/classics/application/classics-service";
import styles from "./jornal.module.css";

/** O que toca agora no Spotify, contra a edição aberta: faixa e posição, e quando a gente leu. */
export interface NoAr { index: number; progressMs: number; lidoEm: number }

const NO_AR_MS = 20_000;

/**
 * Pergunta ao Spotify o que toca, a cada 20 s, só com a aba à vista e só pra
 * edição de hoje. `undefined` enquanto não perguntou: aí vale o que veio com a
 * folha. A folha pede pra reimprimir quando uma faixa termina, pra ela contar.
 */
export function useNoAr(ativo: boolean, dayKey: string, slot: number, onFaixaTerminou: () => void): NoAr | null | undefined {
  const [noAr, setNoAr] = useState<NoAr | null | undefined>(undefined);
  const anterior = useRef<number | null>(null);
  const avisa = useRef(onFaixaTerminou);
  avisa.current = onFaixaTerminou;
  useEffect(() => {
    if (!ativo) { setNoAr(undefined); return; }
    let vivo = true, timer = 0;
    const pergunta = async () => {
      window.clearTimeout(timer);
      if (document.visibilityState === "visible") {
        try {
          const response = await privateFetch(`/api/classics/spotify?slot=${slot}`, { cache: "no-store" });
          // não deu pra ler o Spotify não é "parou de tocar": fica o último que leu
          if (!response.ok) throw new Error(String(response.status));
          const payload = await response.json().catch(() => null);
          const lido = payload?.noAr as { dayKey: string; slot: number; index: number; progressMs: number } | null | undefined;
          if (!vivo) return;
          const agora = lido && lido.dayKey === dayKey && lido.slot === slot ? { index: lido.index, progressMs: lido.progressMs, lidoEm: Date.now() } : null;
          // a faixa que estava no ar saiu (acabou, pulou, parou): a folha reimprime pra contar o que tocou
          if (anterior.current !== null && anterior.current !== (agora?.index ?? null)) avisa.current();
          anterior.current = agora?.index ?? null;
          setNoAr(agora);
        } catch { /* sem sinal: fica o último que leu */ }
      }
      if (vivo) timer = window.setTimeout(() => void pergunta(), NO_AR_MS);
    };
    const volta = () => { if (document.visibilityState === "visible") void pergunta(); };
    void pergunta();
    document.addEventListener("visibilitychange", volta);
    return () => { vivo = false; window.clearTimeout(timer); document.removeEventListener("visibilitychange", volta); };
  }, [ativo, dayKey, slot]);
  return noAr;
}

const PLAY_TEXTO: Record<string, string> = {
  tocando: "tocando no teu Spotify",
  "sem-aparelho": "abre o Spotify em algum aparelho e aperta de novo",
  premium: "tocar daqui pede o Premium; abre lá no Spotify",
  "sem-permissao": "reconecta o Spotify nos ajustes pra tocar daqui",
  erro: "o Spotify não respondeu agora",
};

/**
 * O disco no Spotify, embaixo da foto: tocar no aparelho da pessoa (a partir
 * da faixa que falta), guardar na biblioteca, abrir lá, ou ouvir aqui mesmo
 * no player do Spotify. Sem a conta ligada, ou lendo do arquivo, ficam o
 * abrir e o ouvir aqui.
 */
export function NoSpotify({ disco, slot, conta, proxima, leitura }: { disco: NonNullable<ClassicsView["today"]["spotify"]>; slot: number; conta: SpotifyConta; proxima: number; leitura: boolean }) {
  const [aviso, setAviso] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(disco.saved);
  const [ocupado, setOcupado] = useState(false);
  const [aqui, setAqui] = useState(false);
  useEffect(() => { setGuardado(disco.saved); }, [disco.saved]);
  const id = disco.uri.split(":").pop() ?? "";

  const pede = async (action: "PLAY" | "SAVE") => {
    setOcupado(true); setAviso(null);
    try {
      const response = await privateFetch("/api/classics/spotify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(action === "PLAY" ? { action, slot, position: proxima } : { action, slot }) });
      const payload = await response.json().catch(() => null);
      if (action === "PLAY") setAviso(PLAY_TEXTO[payload?.outcome] ?? PLAY_TEXTO.erro);
      else if (payload?.saved) setGuardado(true);
      else setAviso("não deu pra guardar agora");
    } catch { setAviso(PLAY_TEXTO.erro); }
    finally { setOcupado(false); }
  };

  return (
    <div className={styles.spotify}>
      <div className={styles.spotifyLinha}>
        {!leitura && conta === "conta" && <button type="button" className={styles.edicao2} disabled={ocupado} onClick={() => void pede("PLAY")}>{proxima > 0 ? `tocar da faixa ${proxima + 1}` : "tocar no Spotify"}</button>}
        {/* do arquivo não guarda: o pedido age nas edições de hoje */}
        {!leitura && conta === "conta" && (guardado ? <span className={styles.spotifyFeito}>✓ na tua biblioteca</span>
          : <button type="button" className={styles.edicao2} disabled={ocupado} onClick={() => void pede("SAVE")}>guardar no Spotify</button>)}
        <button type="button" className={styles.edicao2} aria-expanded={aqui} onClick={() => setAqui((v) => !v)}>{aqui ? "fechar o player" : "ouvir aqui"}</button>
        <a className={styles.edicao2} href={disco.url} target="_blank" rel="noreferrer">abrir no Spotify</a>
      </div>
      {aviso && <p className={styles.spotifyAviso} role="status">{aviso}</p>}
      {!leitura && conta === "reconectar" && <p className={styles.spotifyAviso}>Teu Spotify é de antes do Clássico. <a href="/settings">Reconecta nos ajustes</a> pra ele contar o disco e tocar daqui.</p>}
      {aqui && id && (
        <iframe className={styles.embed} title={`Player do Spotify: ${disco.url}`} src={`https://open.spotify.com/embed/album/${encodeURIComponent(id)}`} height={352}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" />
      )}
    </div>
  );
}
