/*
 * O recorte que viaja entre o jornal e a Sala: a capa recortada do papel voa
 * até o lugar dela na outra tela, por cima da troca de rota. Por isso mora
 * fora do React, num nó preso no body: quem sai cria, quem chega pega e pousa.
 *
 * Duas camadas: o fundo (o escuro da sala, que só aparece no pedaço de tela
 * que a folha desocupa) e a capa voando. Ninguém pegou a tempo: o voo se
 * desfaz sozinho, e a tela de baixo aparece como está.
 */

export type Sentido = "sala" | "jornal";
export interface Caixa { left: number; top: number; width: number; height: number }

interface Voo {
  sentido: Sentido;
  raiz: HTMLDivElement;
  fundo: HTMLDivElement;
  corte: HTMLDivElement;
  capa: HTMLDivElement;
  reticula: HTMLDivElement;
  para: HTMLImageElement | null;
  trocou: boolean;
  /** O topo da área que a sala ocupa: a barra do app fica de fora, ela não sai de cena. */
  topo: number;
  raf: number;
  prazo: number;
  anim: Animation | null;
}

let atual: Voo | null = null;

const ESCURO = "#050403";
/** O escuro da sala com a cor da capa por trás (`cor`, qualquer cor de CSS): o mesmo clima da nuvem de luz da Sala. */
const fundoDe = (cor: string | null) =>
  `radial-gradient(62% 56% at 50% 40%, ${cor ? `color-mix(in srgb, ${cor} 34%, transparent)` : "rgba(58, 42, 28, .8)"}, ${ESCURO} 72%)`;

function img(src: string) {
  const i = document.createElement("img");
  i.src = src; i.alt = ""; i.draggable = false; i.decoding = "async";
  i.style.cssText = "position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block";
  return i;
}

/** A imagem já baixada e decodificada, pra capa não piscar no meio do caminho; desiste depois de `ms`. */
export function preCarrega(src: string | null, ms = 900): Promise<boolean> {
  if (!src) return Promise.resolve(false);
  const i = new Image(); i.src = src;
  return Promise.race([i.decode().then(() => true, () => false), new Promise<boolean>((r) => window.setTimeout(() => r(false), ms))]);
}

const poe = (el: HTMLElement, c: Caixa) => {
  el.style.left = `${c.left}px`; el.style.top = `${c.top}px`; el.style.width = `${c.width}px`; el.style.height = `${c.height}px`;
};

export function largaVoo(opcoes: { some?: number } = {}) {
  const v = atual; if (!v) return;
  atual = null;
  cancelAnimationFrame(v.raf); window.clearTimeout(v.prazo);
  // o que ainda estava andando é desfeito antes de sair: quem esperava por ele segue em frente
  const fim = () => { v.raiz.getAnimations({ subtree: true }).forEach((an) => an.cancel()); v.raiz.remove(); };
  if (!opcoes.some) { fim(); return; }
  // só o que sobrou some: o fundo escuro e, se ninguém pegou, a capa
  v.raiz.animate([{ opacity: 1 }, { opacity: 0 }], { duration: opcoes.some, easing: "ease-out", fill: "forwards" }).onfinish = fim;
}

/**
 * Começa um voo: a capa no lugar `de`, o fundo ainda sem tela nenhuma.
 * `src` é a imagem que sai; `para`, a que a outra tela mostra (se for outra, uma vira a outra no fim do caminho).
 */
export function criaVoo({ sentido, de, src, para, cor, reticula = 0, topo, prazo }: {
  sentido: Sentido; de: Caixa; src: string | null; para?: string | null; cor: string | null; reticula?: number; topo: number; prazo: number;
}) {
  largaVoo();
  const raiz = document.createElement("div");
  raiz.setAttribute("aria-hidden", "true");
  raiz.style.cssText = "position:fixed;inset:0;z-index:80;pointer-events:none";
  const fundo = document.createElement("div");
  fundo.style.cssText = `position:absolute;inset:0;background:${fundoDe(cor)};clip-path:inset(100% 0 0 0)`;
  const corte = document.createElement("div");
  corte.style.cssText = "position:absolute;box-sizing:border-box;border:1.5px dashed #161513;visibility:hidden";
  poe(corte, { left: de.left - 5, top: de.top - 5, width: de.width + 10, height: de.height + 10 });
  const capa = document.createElement("div");
  capa.style.cssText = "position:absolute;transform-origin:0 0;overflow:hidden;background:#1a1816;visibility:hidden;box-shadow:0 2px 3px rgba(0,0,0,.35)";
  poe(capa, de);
  if (src) capa.appendChild(img(src));
  const outra = para && para !== src ? img(para) : null;
  if (outra) { outra.style.opacity = "0"; capa.appendChild(outra); }
  // a retícula do jornal: a capa sai do papel ainda com o ponto da impressão, e ganha cor no ar
  const ret = document.createElement("div");
  ret.style.cssText = `position:absolute;inset:0;background:radial-gradient(circle, transparent 36%, #a49d90 44%) 0 0 / 5px 5px;opacity:${reticula}`;
  capa.appendChild(ret);
  raiz.append(fundo, corte, capa);
  document.body.appendChild(raiz);
  atual = { sentido, raiz, fundo, corte, capa, reticula: ret, para: outra, trocou: false, topo, raf: 0, prazo: 0, anim: null };
  atual.prazo = window.setTimeout(() => largaVoo({ some: 240 }), prazo);
  return atual;
}

/** Quem chega pergunta se tem voo vindo pra ele. Pegar desarma o prazo: agora o pouso é de quem pegou. */
export function temVoo(sentido: Sentido) { return atual?.sentido === sentido; }
export function pegaVoo(sentido: Sentido) {
  if (atual?.sentido !== sentido) return false;
  window.clearTimeout(atual.prazo);
  return true;
}

/** A tesoura passa em volta da capa. */
export async function corta(ms: number) {
  const v = atual; if (!v) return;
  v.corte.style.visibility = "visible";
  await v.corte.animate([{ clipPath: "inset(0 100% 0 0)" }, { clipPath: "inset(0 0 0 0)" }], { duration: ms, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" }).finished.catch(() => {});
}

/** Espera a imagem da capa do voo estar pronta pra pintar (no máximo `ms`): trocar a capa da tela por ela não mostra um quadrado vazio. */
export async function capaPronta(ms = 200) {
  const i = atual?.capa.querySelector("img");
  if (!i || (i.complete && i.naturalWidth)) return;
  await Promise.race([i.decode().catch(() => {}), new Promise((ok) => window.setTimeout(ok, ms))]);
}

/** A capa sai do papel: o tracejado vai junto com ela, ela é que voa agora. */
export function soltaCapa() {
  const v = atual; if (!v) return;
  v.corte.remove();
  v.capa.style.visibility = "visible";
}

/** O fundo da sala, no pedaço entre o topo e a borda de cima da folha, enquanto ela anda; `null` cobre até embaixo. */
export function fundoAte(borda: number | null) {
  const v = atual; if (!v) return;
  const de = Math.max(0, v.topo), ate = borda === null ? window.innerHeight : Math.max(de, Math.min(window.innerHeight, borda));
  v.fundo.style.clipPath = `inset(${de}px 0 ${window.innerHeight - ate}px 0)`;
}
/** Segue a borda de cima de `folha` a cada quadro, até `pare()`. */
export function acompanha(folha: HTMLElement) {
  const v = atual; if (!v) return () => {};
  const passo = () => { fundoAte(folha.getBoundingClientRect().top); v.raf = requestAnimationFrame(passo); };
  passo();
  return () => cancelAnimationFrame(v.raf);
}
/** O fundo aparece de uma vez na área toda, num esmaecer curto: é a sala que já estava ali. */
export function cobre(ms: number) {
  const v = atual; if (!v) return Promise.resolve();
  fundoAte(null);
  return v.fundo.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: "ease-out" }).finished.then(() => {}, () => {});
}

/**
 * A capa voa de onde está agora até `alvo`, subindo um pouco no meio do caminho.
 * Chamado de novo no meio de um voo, retoma do ponto em que a capa está: o pouso corrige o alvo estimado.
 */
export async function voa(alvo: Caixa, ms: number, { arco = 40, reticula = 0 }: { arco?: number; reticula?: number } = {}) {
  const v = atual; if (!v) return;
  // retoma de onde a capa está agora, com a animação anterior desfeita
  const r = v.capa.getBoundingClientRect();
  v.anim?.cancel();
  poe(v.capa, { left: r.left, top: r.top, width: r.width, height: r.height });
  v.capa.style.transform = "none";
  const dx = alvo.left - r.left, dy = alvo.top - r.top, sx = alvo.width / Math.max(1, r.width), sy = alvo.height / Math.max(1, r.height);
  const meio = `translate(${(dx * 0.45).toFixed(1)}px, ${(dy * 0.45 - arco).toFixed(1)}px) scale(${(1 + (sx - 1) * 0.5).toFixed(3)}, ${(1 + (sy - 1) * 0.5).toFixed(3)}) rotate(-2deg)`;
  const fim = `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  v.anim = v.capa.animate([
    { transform: "none", boxShadow: "0 2px 3px rgba(0,0,0,.35)" },
    { transform: meio, boxShadow: "0 40px 60px rgba(0,0,0,.55)", offset: arco ? 0.45 : 0.5 },
    { transform: fim, boxShadow: "0 24px 40px rgba(0,0,0,.5)" },
  ], { duration: ms, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" });
  // a retícula: o ponto de jornal some no ar indo pra sala, e volta pousando no papel
  v.reticula.animate([{ opacity: getComputedStyle(v.reticula).opacity }, { opacity: reticula }], { duration: ms * 0.8, delay: reticula ? ms * 0.2 : 0, easing: "ease-out", fill: "forwards" });
  // a outra tela mostra outra imagem da capa: uma vira a outra no fim do caminho
  if (v.para && !v.trocou) {
    v.trocou = true;
    v.para.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: ms, fill: "forwards" });
  }
  await v.anim.finished.catch(() => {});
}
