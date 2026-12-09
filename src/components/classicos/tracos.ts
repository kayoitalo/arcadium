/*
 * Traços à mão parados: o círculo do calendário, os risquinhos da
 * sequência e o desenho do cartão. A caneta que anda na tela é a do app.
 */

export type Rect = { x: number; y: number; w: number; h: number };


// traços à mão
export const roda = (cx: number, cy: number, rx: number, ry: number, s = 0) => {
  let d = "";
  for (let k = 0; k <= 72; k++) {
    const t = k / 72, a = -2.3 + t * Math.PI * 2.16, w = 1 + 0.03 * Math.sin(a * 2 + s) + 0.018 * Math.sin(a * 3 + s * 2) + t * 0.07;
    d += `${k ? "L" : "M"}${(cx + rx * w * Math.cos(a)).toFixed(1)} ${(cy + ry * w * Math.sin(a)).toFixed(1)}`;
  }
  return d;
};
export const traco = (x1: number, x2: number, y: number, s = 0) => {
  const n = Math.max(6, Math.round((x2 - x1) / 22));
  let d = "";
  for (let k = 0; k <= n; k++) { const x = x1 + ((x2 - x1) * k) / n, yy = y + Math.sin(k * 1.3 + s) * 1.5 - (k / n - 0.5) * 2.5; d += `${k ? "L" : "M"}${x.toFixed(1)} ${yy.toFixed(1)}`; }
  return d;
};
export const uniao = (rs: Rect[]): Rect => {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
};
export const curva = (a: { x: number; y: number }, b: { x: number; y: number }, s = 0) => {
  const c = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 50 };
  let d = "";
  for (let k = 0; k <= 28; k++) { const t = k / 28, u = 1 - t, x = u * u * a.x + 2 * u * t * c.x + t * t * b.x, y = u * u * a.y + 2 * u * t * c.y + t * t * b.y + Math.sin(t * 9 + s) * 1.3; d += `${k ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`; }
  return d;
};

