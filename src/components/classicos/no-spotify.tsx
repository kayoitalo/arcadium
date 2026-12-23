"use client";

import { useEffect, useRef, useState } from "react";
import { privateFetch } from "@/lib/http/private-fetch";

/** O que toca agora no Spotify, contra a edição aberta: faixa e posição, e quando a gente leu. */
export interface NoAr { index: number; progressMs: number; lidoEm: number }

const NO_AR_MS = 20_000;

/**
 * Pergunta ao Spotify o que toca, a cada 20 s, só com a aba à vista e só pra
 * edição de hoje. `undefined` enquanto não perguntou: aí vale o que veio com a
 * folha. A folha pede pra reimprimir quando uma faixa termina, pra ela contar.
 * `cutucada` muda quando o visor mandou tocar ou parar: pergunta na hora.
 * `passado` é a sala reouvindo um disco de outro dia: pergunta por aquele dia.
 */
export function useNoAr(ativo: boolean, dayKey: string, slot: number, onFaixaTerminou: () => void, cutucada = 0, passado = false): NoAr | null | undefined {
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
          const response = await privateFetch(`/api/classics/spotify?slot=${slot}${passado ? `&dia=${dayKey}` : ""}`, { cache: "no-store" });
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
  }, [ativo, dayKey, slot, cutucada, passado]);
  return noAr;
}

/** A busca do Spotify já com o disco escrito: pra quando ele não foi achado no catálogo. */
export const buscaNoSpotify = (titulo: string, artista: string) => `https://open.spotify.com/search/${encodeURIComponent(`${titulo} ${artista}`)}`;

export const PLAY_TEXTO: Record<string, string> = {
  tocando: "tocando no teu Spotify",
  pausado: "parou no teu Spotify",
  "sem-aparelho": "abre o Spotify em algum aparelho e aperta de novo",
  premium: "tocar daqui pede o Premium; abre lá no Spotify",
  "sem-permissao": "reconecta o Spotify nos ajustes pra tocar daqui",
  erro: "o Spotify não respondeu agora",
};

/** Pede ao Spotify da pessoa: tocar o disco a partir de uma faixa, parar, ou guardar na biblioteca. `dia` é um disco que já passou, reouvido na sala. */
export async function pedeAoSpotify(pedido: { action: "PLAY"; slot: number; position: number; dia?: string } | { action: "PAUSE" } | { action: "SAVE"; slot: number; dia?: string }): Promise<{ outcome?: string; saved?: boolean } | null> {
  try {
    const response = await privateFetch("/api/classics/spotify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(pedido) });
    return (await response.json().catch(() => null)) as { outcome?: string; saved?: boolean } | null;
  } catch { return null; }
}
