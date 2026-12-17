"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { coverProxyUrl } from "@/lib/cover";
import { carrega } from "./foto";

/**
 * A parte de dentro da capa dupla (ou as páginas do meio do encarte de CD), pra Sala e pra Estante.
 * Vem aberta numa imagem só, as duas metades juntas, ou em duas fotos, uma por metade.
 * `dupla` só liga com tudo carregado: sem a imagem, o disco abre o encarte do Arcadium.
 * `esq` vai no verso da capa que gira; `dir`, na base que fica.
 */
export function useParteDeDentro(dentro: string | null | undefined, dentroDir: string | null | undefined) {
  const esq = coverProxyUrl(dentro ?? null);
  const dir = esq ? coverProxyUrl(dentroDir ?? null) : null;
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let vivo = true;
    setOk(false);
    if (esq) void Promise.all([carrega(esq), dir ? carrega(dir) : Promise.resolve(true)]).then(([a, b]) => { if (vivo) setOk(Boolean(a && b)); });
    return () => { vivo = false; };
  }, [esq, dir]);
  // aberta numa imagem: cada lado mostra a sua metade; em duas fotos, cada lado mostra a foto inteira
  const lado = (src: string | null, metade: "0 0" | "100% 0"): CSSProperties => (dir
    ? { backgroundImage: `url(${src})`, backgroundSize: "cover", backgroundPosition: "center" }
    : { backgroundImage: `url(${esq})`, backgroundSize: "200% 100%", backgroundPosition: metade });
  return { dupla: Boolean(esq) && ok, esq: lado(esq, "0 0"), dir: lado(dir, "100% 0") };
}
