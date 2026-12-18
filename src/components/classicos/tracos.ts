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
export const uniao = (rs: Rect[]): Rect => {
  const x = Math.min(...rs.map((r) => r.x)), y = Math.min(...rs.map((r) => r.y));
  return { x, y, w: Math.max(...rs.map((r) => r.x + r.w)) - x, h: Math.max(...rs.map((r) => r.y + r.h)) - y };
};

