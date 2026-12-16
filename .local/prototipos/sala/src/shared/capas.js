// Capas desenhadas aqui, uma por disco, na paleta da capa real: no app entra a capa de verdade.
// Tudo em pixel (ruído, luz, grão), nada de forma geométrica pura.

const cache = new Map();
const N = 380;

function rng(seed) {
  let h = 2166136261 >>> 0;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = (h + 0x6d2b79f5) | 0; let x = h; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; };
}
function ruido(r) {
  const P = new Uint8Array(512), G = new Float32Array(256);
  for (let i = 0; i < 256; i++) { P[i] = i; G[i] = r(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [P[i], P[j]] = [P[j], P[i]]; }
  for (let i = 0; i < 256; i++) P[i + 256] = P[i];
  const s = (t) => t * t * (3 - 2 * t);
  return (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, a = xi & 255, b = yi & 255;
    const v00 = G[P[P[a] + b]], v10 = G[P[P[a + 1] + b]], v01 = G[P[P[a] + b + 1]], v11 = G[P[P[a + 1] + b + 1]];
    const u = s(xf), v = s(yf);
    return (v00 * (1 - u) + v10 * u) * (1 - v) + (v01 * (1 - u) + v11 * u) * v;
  };
}
const fbm = (n, x, y, o = 5) => { let s = 0, a = 0.5, f = 1, t = 0; for (let i = 0; i < o; i++) { s += a * n(x * f, y * f); t += a; a *= 0.5; f *= 2.03; } return s / t; };
export const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const cl = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const lum = ([r, g, b]) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

function pinta(a) {
  const r = rng(a.key), n = ruido(r), n2 = ruido(r);
  const [c0, c1, c2, c3] = a.pal.map(rgb);
  const c = document.createElement("canvas"); c.width = c.height = N;
  const x = c.getContext("2d"), img = x.createImageData(N, N), d = img.data;
  const sx = r() * 50, sy = r() * 50, lx = 0.25 + r() * 0.5, ly = 0.2 + r() * 0.4;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const u = i / N, v = j / N; let col;
    if (a.estilo === "nevoa") {
      const q = fbm(n, u * 1.6 + sx, v * 1.6 + sy, 4), w = fbm(n2, u * 2.2 + q * 2.6 + sx, v * 2.2 - q * 2.1, 5);
      const luz = Math.exp(-((u - lx) ** 2 + (v - ly) ** 2) * 5.5);
      col = mix(c0, c2, cl((w - 0.38) * 2.6) * 0.85);
      col = mix(col, c1, cl((w - 0.62) * 4) * 0.8 + luz * 0.18);
      col = mix(col, c3, cl(luz * cl((q - 0.5) * 3)) * 0.55);
    } else if (a.estilo === "luz") {
      col = mix(c0, c3, cl(v * 0.9 + (fbm(n, u * 2 + sx, v * 2, 3) - 0.5) * 0.5) * 0.55);
      for (let k = 0; k < 4; k++) {
        const bx = (0.15 + ((k * 0.37 + sx) % 1) * 0.7), by = 0.15 + ((k * 0.61 + sy) % 1) * 0.6, rr = 0.06 + (k % 2) * 0.08;
        const g = Math.exp(-((u - bx) ** 2 + (v - by) ** 2) / rr);
        col = mix(col, k % 2 ? c1 : c2, g * 0.55);
      }
      const halo = Math.exp(-((u - lx) ** 2 * 1.4 + (v - ly) ** 2 * 6) * 9);
      col = mix(col, c1, halo * 0.8);
    } else if (a.estilo === "sol") {
      const papel = mix(c1, c3, fbm(n, u * 3 + sx, v * 3, 4) * 0.25);
      const borda = fbm(n2, u * 6, v * 6, 4) * 0.08;
      const dsol = Math.hypot(u - lx, v - (0.36 + ly * 0.3)) - 0.24 - borda;
      col = mix(papel, c2, cl(-dsol * 16) * 0.9);
      const morro = 0.68 + (fbm(n, u * 2.4 + sx, 3.1, 5) - 0.5) * 0.28;
      col = mix(col, c0, cl((v - morro) * 40));
      col = mix(col, c3, cl((v - morro - 0.12) * 12) * 0.5);
      col = mix(col, c1, Math.exp(-((v - morro) ** 2) * 900) * 0.4);
    } else if (a.estilo === "chuva") {
      col = mix(c0, c3, cl(v * 0.8 + 0.1));
      const vidro = fbm(n, u * 1.4 + sx, v * 1.1, 4);
      col = mix(col, c1, cl((vidro - 0.55) * 3) * 0.55);
      col = mix(col, c2, Math.exp(-((u - lx) ** 2 + (v - ly) ** 2) * 7) * 0.6);
      const fio = n2(u * 140, v * 3.5 + Math.floor(u * 140) * 0.37);
      col = mix(col, c1, cl((fio - 0.78) * 6) * 0.45);
    } else if (a.estilo === "tijolo") {
      const h = fbm(n, u * 5 + sx, v * 5 + sy, 6), hx = fbm(n, u * 5 + sx + 0.004, v * 5 + sy, 6);
      const sombra = cl(0.5 + (hx - h) * 60);
      col = mix(c1, c3, cl((h - 0.45) * 1.6) * 0.5);
      col = mix(col, [255, 255, 255], (sombra - 0.5) * 0.5);
      const mancha = fbm(n2, u * 1.6, v * 1.2 + sy, 4);
      col = mix(col, c2, cl((mancha - 0.58) * 5) * 0.55);
    } else { // traco: papel
      const f = fbm(n, u * 9 + sx, v * 9, 3);
      col = mix(c0, c3, (f - 0.5) * 0.35 + 0.08);
    }
    const vin = cl(1 - ((u - 0.5) ** 2 + (v - 0.5) ** 2) * 0.9);
    const grao = (r() - 0.5) * 22;
    const p = (j * N + i) * 4;
    d[p] = col[0] * vin + grao; d[p + 1] = col[1] * vin + grao; d[p + 2] = col[2] * vin + grao; d[p + 3] = 255;
  }
  x.putImageData(img, 0, 0);

  if (a.estilo === "traco" || a.estilo === "tijolo") {
    // tinta à mão: linhas que seguem o campo de ruído
    x.lineCap = "round";
    const tinta = a.estilo === "traco" ? c1 : c0;
    for (let k = 0; k < (a.estilo === "traco" ? 150 : 34); k++) {
      let px = r() * N, py = r() * N * (a.estilo === "traco" ? 1 : 0.5) + (a.estilo === "traco" ? 0 : N * 0.18);
      const destaque = k % 23 === 0;
      x.strokeStyle = `rgba(${(destaque ? c2 : tinta).join(",")},${destaque ? 0.85 : 0.28 + r() * 0.4})`;
      x.lineWidth = destaque ? 2.6 : 0.6 + r() * 1.4;
      x.beginPath(); x.moveTo(px, py);
      for (let s = 0; s < 70; s++) { const ang = n2(px / 90 + sx, py / 90) * Math.PI * 4; px += Math.cos(ang) * 4; py += Math.sin(ang) * 4; x.lineTo(px, py); }
      x.stroke();
    }
  }

  // o nome, pequeno, como em capa de verdade
  const claro = lum(a.estilo === "sol" || a.estilo === "tijolo" ? c1 : c0) < 0.45;
  x.fillStyle = claro ? "rgba(245,240,230,.88)" : "rgba(20,18,16,.85)";
  x.textBaseline = "alphabetic";
  const fam = '"Archivo", system-ui, sans-serif';
  const emCima = r() > 0.5;
  x.font = `800 ${Math.round(N * 0.034)}px ${fam}`;
  try { x.letterSpacing = "3px"; } catch { /* */ }
  x.fillText(a.artista.toUpperCase(), N * 0.07, emCima ? N * 0.1 : N * 0.86);
  x.font = `300 ${Math.round(N * 0.05)}px ${fam}`;
  try { x.letterSpacing = "0px"; } catch { /* */ }
  x.fillText(a.titulo.length > 26 ? a.titulo.slice(0, 25) + "…" : a.titulo, N * 0.07, emCima ? N * 0.165 : N * 0.925);
  return c;
}

/** A capa, como imagem. */
export function capa(a) {
  const k = `c:${a.key}`;
  if (!cache.has(k)) cache.set(k, pinta(a).toDataURL("image/jpeg", 0.9));
  return cache.get(k);
}

/** A capa desfeita em luz: reduzida a 18px e esticada de volta, sem filtro nenhum. */
export function difusa(a) {
  const k = `d:${a.key}`;
  if (!cache.has(k)) {
    const img = pinta(a), s = document.createElement("canvas"); s.width = s.height = 18;
    s.getContext("2d").drawImage(img, 0, 0, 18, 18);
    const b = document.createElement("canvas"); b.width = b.height = 240;
    const x = b.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(s, 0, 0, 240, 240);
    cache.set(k, b.toDataURL("image/jpeg", 0.85));
  }
  return cache.get(k);
}

/** As chapas de impressão: ciano, magenta e amarelo; multiplicadas, voltam a ser a capa. */
export function chapas(a) {
  const k = `p:${a.key}`;
  if (!cache.has(k)) {
    const src = pinta(a), d = src.getContext("2d").getImageData(0, 0, N, N).data;
    const out = [0, 1, 2].map((ch) => {
      const c = document.createElement("canvas"); c.width = c.height = N;
      const x = c.getContext("2d"), img = x.createImageData(N, N), o = img.data;
      for (let p = 0; p < d.length; p += 4) { o[p] = 255; o[p + 1] = 255; o[p + 2] = 255; o[p + ch] = d[p + ch]; o[p + 3] = 255; }
      x.putImageData(img, 0, 0);
      return c.toDataURL("image/jpeg", 0.9);
    });
    cache.set(k, out);
  }
  return cache.get(k);
}

/** A cor da lombada: o tom dominante, e se o texto vai claro ou escuro. */
export function lombadaCor(a) {
  const c0 = rgb(a.pal[0]);
  return { fundo: a.pal[0], tinta: lum(c0) < 0.5 ? "#f1ece2" : "#151412", acento: a.pal[2] };
}

/** Grão de papel em SVG (feTurbulence), pra fundo estático: nunca animado. */
export const grao = (freq = 0.85, alpha = 0.5, seed = 3) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='3' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${alpha} 0'/></filter><rect width='100%' height='100%' fill='transparent' filter='url(%23g)'/></svg>`)}")`;

/** Veio de madeira: ruído esticado na horizontal, veio escuro e reflexo claro. */
const MADEIRA = "<svg xmlns='http://www.w3.org/2000/svg' width='900' height='300'><filter id='w' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.004 0.14' numOctaves='4' seed='8' stitchTiles='stitch' result='a'/><feColorMatrix in='a' values='0 0 0 0 0.06  0 0 0 0 0.03  0 0 0 0 0.01  0 0 0 A1 -A2' result='esc'/><feTurbulence type='fractalNoise' baseFrequency='0.002 0.06' numOctaves='3' seed='21' stitchTiles='stitch' result='b'/><feColorMatrix in='b' values='0 0 0 0 0.95  0 0 0 0 0.72  0 0 0 0 0.48  0 0 0 B1 -B2' result='cla'/><feMerge><feMergeNode in='cla'/><feMergeNode in='esc'/></feMerge></filter><rect width='100%' height='100%' fill='transparent' filter='url(#w)'/></svg>";
export const madeira = (alpha = 0.55) =>
  `url("data:image/svg+xml,${encodeURIComponent(MADEIRA.replace("A1", (alpha * 2.1).toFixed(2)).replace("A2", (alpha * 0.9).toFixed(2)).replace("B1", (alpha * 1.1).toFixed(2)).replace("B2", (alpha * 0.58).toFixed(2)))}")`;
