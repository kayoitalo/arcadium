/*
 * A caneta do jornal: viaja pela folha, grifa a manchete, circula, escreve
 * à mão. Cada marca tem uma chave; marcar de novo com a mesma forma não
 * redesenha, e tirar apaga só aquela. As marcas ficam em duas camadas de
 * SVG da folha: "sob" (atrás do texto, o grifo) e "sobre" (por cima).
 */
const NS = "http://www.w3.org/2000/svg";
const MARCA = "#f3d31b";

export type Rect = { x: number; y: number; w: number; h: number };
export type Forma = { d: string; larg?: number } | { texto: string; x: number; y: number; rot?: number; tam: number };
export interface Marca {
  camada: "sob" | "sobre";
  els: () => Array<Element | null | undefined>;
  forma: (rects: Rect[][]) => Forma[];
  larg?: number;
  opac?: number;
  dur?: number;
}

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

const quadro = () => new Promise<number>((r) => requestAnimationFrame(r));

export class Caneta {
  private marcas = new Map<string, { m: Marca; g: SVGGElement; assin: string }>();
  private fila: Promise<void> = Promise.resolve();
  private ponta: { x: number; y: number } | null = null;
  private bicoG: SVGGElement | null = null;
  private apaga = 0;
  private vivo = true;

  constructor(private folha: HTMLElement, private cam: { sob: SVGSVGElement; sobre: SVGSVGElement }, private reduz: () => boolean, private fonte: string) {}

  destroi() { this.vivo = false; window.clearTimeout(this.apaga); }

  caixa(el: Element | null | undefined): Rect[] {
    if (!el || !el.isConnected) return [];
    const b = this.folha.getBoundingClientRect();
    return [...el.getClientRects()].filter((r) => r.width > 0).map((r) => ({ x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }));
  }

  mede() {
    const w = this.folha.offsetWidth, h = this.folha.offsetHeight;
    for (const s of Object.values(this.cam)) { s.setAttribute("viewBox", `0 0 ${w} ${h}`); s.style.width = `${w}px`; s.style.height = `${h}px`; }
  }

  private bico() {
    if (!this.bicoG) {
      this.bicoG = document.createElementNS(NS, "g");
      this.bicoG.style.transition = "opacity 420ms";
      this.bicoG.innerHTML = `<circle r="10" fill="rgba(22,21,19,.14)"/><circle r="4.6" fill="${MARCA}" stroke="#161513" stroke-width="1.6"/>`;
    }
    if (!this.bicoG.isConnected) this.cam.sobre.appendChild(this.bicoG);
    return this.bicoG;
  }
  private poe(p: { x: number; y: number }) { const g = this.bico(); g.style.opacity = "1"; g.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)})`); this.ponta = { x: p.x, y: p.y }; }

  private async viaja(alvo: { x: number; y: number }) {
    if (!this.ponta) { this.ponta = { x: alvo.x, y: alvo.y }; return; }
    const de = { ...this.ponta }, dx = alvo.x - de.x, dy = alvo.y - de.y, dist = Math.hypot(dx, dy);
    if (dist < 4) return;
    const c = { x: (de.x + alvo.x) / 2 - dy * 0.2, y: (de.y + alvo.y) / 2 + dx * 0.2 }, dur = Math.min(620, 180 + dist * 0.45), t0 = performance.now();
    while (this.vivo) {
      const t = Math.min(1, (performance.now() - t0) / dur), e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2, u = 1 - e;
      this.poe({ x: u * u * de.x + 2 * u * e * c.x + e * e * alvo.x, y: u * u * de.y + 2 * u * e * c.y + e * e * alvo.y });
      if (t >= 1) break;
      await quadro();
    }
  }

  private async risca(p: SVGPathElement, dur: number) {
    if (!p.isConnected) return;
    const L = p.getTotalLength();
    await this.viaja(p.getPointAtLength(0));
    const t0 = performance.now();
    while (this.vivo) {
      if (!p.isConnected) return;
      const t = Math.min(1, (performance.now() - t0) / dur), e = 1 - Math.pow(1 - t, 2.2);
      p.style.strokeDashoffset = (L * (1 - e)).toFixed(1);
      this.poe(p.getPointAtLength(L * e));
      if (t >= 1) break;
      await quadro();
    }
    p.style.strokeDasharray = ""; p.style.strokeDashoffset = "";
  }

  private some() { window.clearTimeout(this.apaga); this.apaga = window.setTimeout(() => { if (this.bicoG) this.bicoG.style.opacity = "0"; }, 650); }

  private cria(m: Marca, formas: Forma[]) {
    const g = document.createElementNS(NS, "g");
    for (const f of formas) {
      if ("texto" in f) {
        const t = document.createElementNS(NS, "text");
        t.textContent = f.texto;
        t.setAttribute("x", String(f.x)); t.setAttribute("y", String(f.y)); t.setAttribute("text-anchor", "middle");
        t.setAttribute("transform", `rotate(${f.rot ?? 0} ${f.x} ${f.y})`);
        t.setAttribute("fill", "#161513");
        t.style.fontFamily = this.fonte; t.style.fontSize = `${f.tam}px`; t.style.fontVariationSettings = '"wdth" 64, "wght" 900';
        g.appendChild(t);
        continue;
      }
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", f.d); p.setAttribute("fill", "none"); p.setAttribute("stroke", MARCA);
      p.setAttribute("stroke-width", String(f.larg ?? m.larg ?? 3)); p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round");
      if (m.opac) p.setAttribute("opacity", String(m.opac));
      g.appendChild(p);
    }
    this.cam[m.camada].appendChild(g);
    return g;
  }

  private formaDe(m: Marca) { const rr = m.els().map((el) => this.caixa(el)); return rr.some((r) => r.length) ? m.forma(rr) : []; }
  private static assinatura(formas: Forma[]) { return formas.map((f) => ("d" in f ? f.d : `${f.texto}${f.x}`)).join("|"); }

  marca(key: string, m: Marca) {
    const formas = this.formaDe(m), assin = Caneta.assinatura(formas), velha = this.marcas.get(key);
    if (velha && velha.assin === assin) { velha.m = m; return; }
    if (velha) this.tira(key);
    if (!formas.length) return;
    const reg = { m, g: this.cria(m, formas), assin };
    this.marcas.set(key, reg);
    if (this.reduz() || m.dur === 0) return;
    const paths = [...reg.g.querySelectorAll("path")], textos = [...reg.g.querySelectorAll("text")];
    paths.forEach((p) => { const L = p.getTotalLength(); p.style.strokeDasharray = `${L} ${L + 4}`; p.style.strokeDashoffset = String(L); });
    textos.forEach((t) => { t.style.opacity = "0"; });
    this.fila = this.fila.then(async () => {
      if (this.marcas.get(key) !== reg || !this.vivo) return;
      for (const p of paths) await this.risca(p, m.dur ?? 520);
      textos.forEach((t) => { t.style.opacity = "1"; t.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); });
      this.some();
    }).catch(() => {});
  }

  tira(key: string) {
    const r = this.marcas.get(key);
    if (!r) return;
    this.marcas.delete(key);
    if (this.reduz()) { r.g.remove(); return; }
    r.g.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 280 }).onfinish = () => r.g.remove();
  }

  refaz() {
    this.mede();
    for (const [key, r] of this.marcas) {
      const formas = this.formaDe(r.m);
      r.g.remove();
      if (!formas.length) { this.marcas.delete(key); continue; }
      r.g = this.cria(r.m, formas); r.assin = Caneta.assinatura(formas);
    }
  }
}
