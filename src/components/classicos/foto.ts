/*
 * A foto da primeira página: a capa do disco num estúdio, com o vinil
 * saindo dela, impressa em pontinhos nas cores da própria capa. `k` é
 * quanto de tinta já caiu (o quanto tu ouviu), `nit` é a foto nítida por
 * cima, quando o disco fecha. A capa chega pelo proxy do app, na mesma
 * origem, então dá pra ler os pixels.
 */
export type Fonte = CanvasImageSource & { width: number; height: number };

const rgb = (tint: string | null, fallback: string) => (tint ? `rgb(${tint.split(" ").join(",")})` : fallback);

/** Sem capa (ou antes dela chegar): uma capa tipográfica, com o nome do disco. */
export function capaTipografica(title: string, artist: string, year: number, family: string): HTMLCanvasElement {
  const c = document.createElement("canvas"); c.width = c.height = 400;
  const x = c.getContext("2d")!;
  x.fillStyle = "#2a2824"; x.fillRect(0, 0, 400, 400);
  const g = x.createRadialGradient(290, 80, 20, 220, 180, 360); g.addColorStop(0, "rgba(255,255,255,.18)"); g.addColorStop(1, "rgba(0,0,0,.45)"); x.fillStyle = g; x.fillRect(0, 0, 400, 400);
  x.fillStyle = "#efe9de";
  const pal = title.toUpperCase().split(/\s+/); let tam = 124, linhas: string[] = [];
  for (; tam >= 30; tam -= 4) {
    x.font = `900 ${tam}px ${family}`; linhas = []; let cur = "";
    for (const p of pal) { const t = cur ? `${cur} ${p}` : p; if (x.measureText(t).width <= 336) cur = t; else { if (cur) linhas.push(cur); cur = p; } }
    if (cur) linhas.push(cur);
    if (linhas.length <= 4 && linhas.every((l) => x.measureText(l).width <= 336)) break;
  }
  linhas.forEach((l, i) => x.fillText(l, 32, 26 + tam * 0.86 * (i + 1)));
  x.font = `700 16px ${family}`; x.fillText(`${artist.toUpperCase()} · ${year}`.slice(0, 40), 32, 372);
  return c;
}

/** O estúdio: fundo, vinil com sulcos e selo girando, e a capa por cima. 680×480 em unidades de cena. */
export function cena(x: CanvasRenderingContext2D, capa: Fonte, tint: string | null, rotulo: string, vx: number, ang: number, family: string) {
  const g = x.createLinearGradient(0, 0, 0, 480); g.addColorStop(0, "#a49d90"); g.addColorStop(0.72, "#7f786c"); g.addColorStop(1, "#5d574e");
  x.fillStyle = g; x.fillRect(0, 0, 680, 480);
  const lz = x.createRadialGradient(250, 210, 30, 250, 230, 420); lz.addColorStop(0, "rgba(255,250,240,.38)"); lz.addColorStop(1, "rgba(255,250,240,0)");
  x.fillStyle = lz; x.fillRect(0, 0, 680, 480);
  x.save(); x.translate(vx, 240);
  x.fillStyle = "#121110"; x.beginPath(); x.arc(0, 0, 196, 0, 7); x.fill();
  x.strokeStyle = "rgba(255,255,255,.07)"; x.lineWidth = 1.2;
  for (let r = 74; r < 190; r += 6) { x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); }
  x.fillStyle = "rgba(255,255,255,.16)";
  for (const [a0, a1] of [[-1.3, -0.82], [1.85, 2.3]]) { x.beginPath(); x.moveTo(0, 0); x.arc(0, 0, 192, a0, a1); x.closePath(); x.fill(); }
  x.rotate(ang);
  x.fillStyle = rgb(tint, "#d8d0c0"); x.beginPath(); x.arc(0, 0, 66, 0, 7); x.fill();
  x.fillStyle = "rgba(0,0,0,.72)"; x.textAlign = "center";
  x.font = `800 15px ${family}`; x.fillText(rotulo.toUpperCase().slice(0, 16), 0, -26);
  x.font = `600 10px ${family}`; x.fillText("LADO A", 0, 46);
  x.fillStyle = "#f6f3ec"; x.beginPath(); x.arc(0, 0, 5, 0, 7); x.fill();
  x.restore(); x.textAlign = "start";
  x.save(); x.shadowColor = "rgba(0,0,0,.5)"; x.shadowBlur = 34; x.shadowOffsetY = 16; x.fillStyle = "#222"; x.fillRect(40, 40, 400, 400); x.restore();
  x.drawImage(capa, 40, 40, 400, 400);
}

/** Pinta em pontinhos, nas cores da fonte. */
export function pinta(x: CanvasRenderingContext2D, w: number, h: number, fonte: HTMLCanvasElement, k: number, nit: number, papel: string, nitida: HTMLCanvasElement | null) {
  x.fillStyle = papel; x.fillRect(0, 0, w, h);
  // papel escuro: o ponto mede a luz, não a sombra, e sai mais claro que a cor de origem
  const noite = escuro(papel);
  if (nit < 1) {
    const FW = fonte.width, FH = fonte.height, d = fonte.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, FW, FH).data, sx = FW / w, sy = FH / h;
    const gp = Math.max(3.6, Math.min(7, w / 84)), R = gp * 0.64 * k, Lp = 0.92;
    for (let row = 0, y = gp * 0.4; y < h + gp; row++, y += gp * 0.87) {
      for (let xx = row % 2 ? gp / 2 : 0; xx < w + gp; xx += gp) {
        const o = (Math.min(FH - 1, (y * sy) | 0) * FW + Math.min(FW - 1, (xx * sx) | 0)) * 4, r = d[o], g = d[o + 1], b = d[o + 2];
        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255, ink = noite ? (lum - 0.06) / 0.94 : (Lp - lum) / Lp;
        if (ink <= 0.04) continue;
        const rad = R * Math.sqrt(ink);
        if (rad < 0.35) continue;
        const f = noite ? 1.15 : 0.8;
        x.fillStyle = `rgb(${Math.min(255, r * f + (noite ? 18 : 0)) | 0},${Math.min(255, g * f + (noite ? 18 : 0)) | 0},${Math.min(255, b * f + (noite ? 18 : 0)) | 0})`; x.beginPath(); x.arc(xx, y, rad, 0, 6.2832); x.fill();
      }
    }
  }
  if (nit > 0 && nitida) { x.globalAlpha = nit; x.drawImage(nitida, 0, 0, w, h); x.globalAlpha = 1; }
}

export function imprime(cv: HTMLCanvasElement, fonte: HTMLCanvasElement, k: number, nit: number, papel: string, nitida: HTMLCanvasElement | null) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
  if (!w || !h) return;
  const W = Math.round(w * dpr), H = Math.round(h * dpr);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const x = cv.getContext("2d")!; x.setTransform(dpr, 0, 0, dpr, 0, 0);
  pinta(x, w, h, fonte, k, nit, papel, nitida);
}

/** A cena de hoje em duas resoluções: a baixa é amostrada pelos pontinhos, a alta sai nítida. */
export class FotoDoDia {
  baixa = document.createElement("canvas");
  alta = document.createElement("canvas");
  constructor(public capa: Fonte, public tint: string | null, private rotulo: string, private family: string) {
    this.baixa.width = 425; this.baixa.height = 300; this.baixa.getContext("2d", { willReadFrequently: true });
    this.alta.width = 1360; this.alta.height = 960;
  }
  hoje(vx: number, ang: number) { const x = this.baixa.getContext("2d")!; x.setTransform(0.625, 0, 0, 0.625, 0, 0); cena(x, this.capa, this.tint, this.rotulo, vx, ang, this.family); }
  hojeAlta(vx: number, ang: number) { const x = this.alta.getContext("2d")!; x.setTransform(2, 0, 0, 2, 0, 0); cena(x, this.capa, this.tint, this.rotulo, vx, ang, this.family); }
}

/** Uma cena parada, pequena, pras edições anteriores. */
export function cenaParada(capa: Fonte, tint: string | null, rotulo: string, family: string): HTMLCanvasElement {
  const s = document.createElement("canvas"); s.width = 340; s.height = 240;
  const x = s.getContext("2d", { willReadFrequently: true })!; x.scale(0.5, 0.5); cena(x, capa, tint, rotulo, 345, 0.5, family);
  return s;
}

/** Carrega uma imagem pelo proxy; null se não vier. */
export function carrega(src: string | null): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const image = new Image(); image.decoding = "async";
    image.onload = () => resolve(image); image.onerror = () => resolve(null);
    image.src = src;
  });
}

// cor: a folha leva um tom da capa
const escuro = (cor: string) => {
  const [r, g, b] = cor.startsWith("#") ? [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16)) : (cor.match(/\d+/g)?.map(Number) ?? [235, 230, 218]);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b < 110;
};
const canais = (tint: string) => tint.split(" ").map(Number);
/** O papel do dia, puxado pra cor da capa. À noite o papel é escuro e a tinta, clara. */
export function folhaDe(tint: string | null, noite = false): string {
  const base = noite ? [26, 25, 23] : [235, 230, 218];
  if (!tint) return `rgb(${base.join(",")})`;
  const [r, g, b] = canais(tint), mx = Math.max(r, g, b), mn = Math.min(r, g, b), sat = mx ? (mx - mn) / mx : 0, t = sat > 0.25 ? (noite ? 0.13 : 0.17) : (noite ? 0.05 : 0.07);
  return `rgb(${base.map((v, i) => Math.round(v + ([r, g, b][i] - v) * t)).join(",")})`;
}
export function tintaDe(tint: string | null): string {
  if (!tint) return "#625c54";
  const [r, g, b] = canais(tint), luz = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  return luz > 0.78 ? "#141312" : `rgb(${r},${g},${b})`;
}
