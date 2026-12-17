"use client";

import { useEffect, useState } from "react";

/**
 * A capa desfeita em luz, pronta de antemão: reduzida a 12 px, ampliada de novo
 * com suavização e mais saturada, vira uma imagem que já nasce borrada. O fundo
 * da Sala respira com ela sem um blur de tela inteira refeito a cada quadro.
 */
const prontas = new Map<string, string>();

function borra(img: HTMLImageElement): string | null {
  const miudo = document.createElement("canvas");
  miudo.width = miudo.height = 12;
  const m = miudo.getContext("2d", { willReadFrequently: true });
  if (!m) return null;
  m.imageSmoothingQuality = "high";
  m.drawImage(img, 0, 0, 12, 12);
  // saturação 1.3, como o filtro antigo
  const px = m.getImageData(0, 0, 12, 12);
  for (let i = 0; i < px.data.length; i += 4) {
    const [r, g, b] = [px.data[i], px.data[i + 1], px.data[i + 2]];
    const l = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    px.data[i] = l + (r - l) * 1.3; px.data[i + 1] = l + (g - l) * 1.3; px.data[i + 2] = l + (b - l) * 1.3;
  }
  m.putImageData(px, 0, 0);
  // ampliar em dois passos deixa a luz macia, sem o xadrez de um pulo só
  const meio = document.createElement("canvas");
  meio.width = meio.height = 32;
  const c1 = meio.getContext("2d");
  const grande = document.createElement("canvas");
  grande.width = grande.height = 96;
  const c2 = grande.getContext("2d");
  if (!c1 || !c2) return null;
  c1.imageSmoothingQuality = c2.imageSmoothingQuality = "high";
  c1.drawImage(miudo, 0, 0, 32, 32);
  c2.drawImage(meio, 0, 0, 96, 96);
  return grande.toDataURL("image/jpeg", 0.85);
}

export function useCapaBorrada(src: string | null): string | null {
  const [url, setUrl] = useState<string | null>(() => (src ? prontas.get(src) ?? null : null));
  useEffect(() => {
    if (!src) { setUrl(null); return; }
    const pronta = prontas.get(src);
    if (pronta) { setUrl(pronta); return; }
    let vivo = true;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      let feita: string | null = null;
      try { feita = borra(img); } catch { feita = null; }
      if (feita) prontas.set(src, feita);
      if (vivo) setUrl(feita);
    };
    img.src = src;
    return () => { vivo = false; };
  }, [src]);
  return url;
}
