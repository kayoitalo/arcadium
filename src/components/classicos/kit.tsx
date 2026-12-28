"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AnimatePresence, motion, useAnimationFrame, useMotionTemplate, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "framer-motion";
import type { Ficha } from "@/modules/classics/domain/portas";
import styles from "./kit.module.css";

/*
 * As peças que o Clássico e a Sala dividem: o vinil, a capa com o verso, o
 * carimbo, a roda da caneta presa na caixa e o texto que assenta como tinta.
 * Tudo anda por mola; o que segue o mouse é MotionValue, sem rerender.
 */

/** A mola da casa: firme, com um tranco pequeno no fim. */
export const MOLA = { type: "spring", stiffness: 170, damping: 22, mass: 1 } as const;
/** A mesma mola, mais pesada: o que tem massa de verdade (o vinil, a capa, o encarte). */
export const molaPesada = (fator = 0.45, amortece = 1) => ({ ...MOLA, stiffness: MOLA.stiffness * fator, damping: MOLA.damping * amortece });

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const dois = (n: number) => String(n).padStart(2, "0");
/** Fora do React (efeitos, canvas, rolagem): a pessoa pediu menos movimento? */
export const reduzido = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** A fonte do corpo, pra desenhar no canvas com a mesma letra da folha. */
export const familia = () => (typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily : "sans-serif");

/** Grão de papel em SVG (feTurbulence), pra fundo parado: nunca animado. */
export const grao = (freq = 0.85, alpha = 0.5, seed = 3) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='240' height='240'><filter id='g'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='3' seed='${seed}' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 ${alpha} 0'/></filter><rect width='100%' height='100%' fill='transparent' filter='url(%23g)'/></svg>`)}")`;

const MADEIRA = "<svg xmlns='http://www.w3.org/2000/svg' width='900' height='300'><filter id='w' x='0' y='0' width='100%' height='100%'><feTurbulence type='fractalNoise' baseFrequency='0.004 0.14' numOctaves='4' seed='8' stitchTiles='stitch' result='a'/><feColorMatrix in='a' values='0 0 0 0 0.06  0 0 0 0 0.03  0 0 0 0 0.01  0 0 0 A1 -A2' result='esc'/><feTurbulence type='fractalNoise' baseFrequency='0.002 0.06' numOctaves='3' seed='21' stitchTiles='stitch' result='b'/><feColorMatrix in='b' values='0 0 0 0 0.95  0 0 0 0 0.72  0 0 0 0 0.48  0 0 0 B1 -B2' result='cla'/><feMerge><feMergeNode in='cla'/><feMergeNode in='esc'/></feMerge></filter><rect width='100%' height='100%' fill='transparent' filter='url(#w)'/></svg>";
/** Veio de madeira: ruído esticado na horizontal, veio escuro e reflexo claro. */
export const madeira = (alpha = 0.55) =>
  `url("data:image/svg+xml,${encodeURIComponent(MADEIRA.replace("A1", (alpha * 2.1).toFixed(2)).replace("A2", (alpha * 0.9).toFixed(2)).replace("B1", (alpha * 1.1).toFixed(2)).replace("B2", (alpha * 0.58).toFixed(2)))}")`;

/** Os filtros de tinta, uma vez por tela: o carimbo que não pega por igual e a caneta que espalha no papel. */
/**
 * Aparelho leve: celular, ou computador com pouco núcleo ou pouca memória. Nele, os filtros
 * de tinta em texto que se mexe e o desfoque palavra por palavra saem; o resto fica igual.
 * Marca o <html> com data-leve, que as folhas de estilo leem.
 */
function aparelhoLeve(): boolean {
  if (typeof window === "undefined") return false;
  const nav = navigator as Navigator & { deviceMemory?: number };
  return window.matchMedia("(pointer: coarse)").matches || (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4;
}

export function Filtros() {
  useEffect(() => {
    if (aparelhoLeve()) document.documentElement.dataset.leve = "";
  }, []);
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false">
      <defs>
        <filter id="arc-tinta-carimbo" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="t" />
          <feDisplacementMap in="SourceGraphic" in2="t" scale="3.2" result="d" />
          <feTurbulence type="fractalNoise" baseFrequency="0.06 0.5" numOctaves="3" seed="11" result="falhas" />
          <feColorMatrix in="falhas" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 1.5" result="mascara" />
          <feComposite in="d" in2="mascara" operator="in" />
        </filter>
        <filter id="arc-tinta-papel" x="-5%" y="-20%" width="110%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="2" result="t" />
          <feDisplacementMap in="SourceGraphic" in2="t" scale="1.4" />
        </filter>
      </defs>
    </svg>
  );
}

/**
 * O vinil: gira com inércia de prato, sobe em um segundo e desce devagar; o
 * brilho não gira junto, ele vem da luz da sala. Com o selo real da edição,
 * é ele que gira no meio; sem, o selo na cor da capa.
 */
export function Vinil({ tocando, rotulo, titulo, lado = "Lado A", selo, luzX, className, style }: {
  tocando: boolean; rotulo: string; titulo: string; lado?: string; selo?: string | null; luzX?: MotionValue<number>; className?: string; style?: CSSProperties;
}) {
  const reduzido = useReducedMotion();
  // o selo real não veio: fica o selo na cor da capa
  const [falhou, setFalhou] = useState<string | null>(null);
  const real = selo && falhou !== selo ? selo : null;
  const ang = useMotionValue(0), vel = useRef(0);
  useAnimationFrame((_, dt) => {
    if (reduzido) return;
    const alvo = tocando ? 33.3 * 6 : 0, k = tocando ? 0.0028 : 0.0011;
    vel.current += (alvo - vel.current) * Math.min(1, dt * k);
    if (Math.abs(vel.current) < 0.01) return;
    ang.set((ang.get() + (vel.current * Math.min(dt, 64)) / 1000) % 360);
  });
  const meio = useMotionValue(0.5);
  const brilho = useTransform(luzX ?? meio, [0, 1], [-60, 60]);
  const conic = useMotionTemplate`conic-gradient(from ${brilho}deg at 50% 50%, transparent 0deg, rgba(255,255,255,.16) 14deg, rgba(255,255,255,.02) 34deg, transparent 60deg, transparent 180deg, rgba(255,255,255,.13) 194deg, rgba(255,255,255,.02) 214deg, transparent 240deg)`;
  return (
    <div className={`${styles.vinil} ${className ?? ""}`} style={style} aria-hidden="true">
      <motion.div className={styles.disco} style={{ rotate: ang }}>
        <div className={styles.rotulo} data-selo={real ? true : undefined}
          style={real ? undefined : { background: `radial-gradient(circle at 40% 35%, color-mix(in srgb, ${rotulo} 80%, #fff), ${rotulo} 60%, color-mix(in srgb, ${rotulo} 70%, #000))` }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {real && <img className={styles.selo} src={real} alt="" draggable={false} onError={() => setFalhou(real)} />}
          <span className={styles.rotuloT}>{titulo}</span>
          <span className={styles.rotuloL}>{lado} · 33⅓</span>
          <i className={styles.furo} />
        </div>
      </motion.div>
      <motion.div className={styles.brilho} style={{ background: conic }} />
    </div>
  );
}

/**
 * A capa de papelão: inclina pra mão com sombra projetada que corre ao
 * contrário, reflexo que segue o mouse, o anel gasto do disco e, virando,
 * o verso. `vivo` passeia uma luz por cima enquanto toca.
 */
export function Manga({ frente, alt, virada, verso, vivo = false, inclina = true, forca = 1, children, className, onLuz }: {
  frente: ReactNode; alt?: string; virada: boolean; verso: ReactNode; vivo?: boolean; inclina?: boolean; forca?: number; children?: ReactNode; className?: string; onLuz?: (x: MotionValue<number>) => void;
}) {
  const mx = useMotionValue(0.5), my = useMotionValue(0.5);
  const sx = useSpring(mx, { stiffness: 120, damping: 18 }), sy = useSpring(my, { stiffness: 120, damping: 18 });
  const rx = useTransform(sy, [0, 1], [7 * forca, -7 * forca]), ry = useTransform(sx, [0, 1], [-9 * forca, 9 * forca]);
  const gx = useTransform(sx, (v) => `${v * 100}%`), gy = useTransform(sy, (v) => `${v * 100}%`);
  const reflexo = useMotionTemplate`radial-gradient(120% 90% at ${gx} ${gy}, rgba(255,250,240,.22), rgba(255,250,240,0) 48%)`;
  const sombraX = useTransform(sx, [0, 1], [18 * forca, -18 * forca]), sombraY = useTransform(sy, [0, 1], [26, 6]);
  useEffect(() => { onLuz?.(sx); }, [onLuz, sx]);
  return (
    <div className={`${styles.palco} ${className ?? ""}`} aria-label={alt} role={alt ? "img" : undefined}
      onPointerMove={(e) => { if (!inclina) return; const r = e.currentTarget.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width); my.set((e.clientY - r.top) / r.height); }}
      onPointerLeave={() => { mx.set(0.5); my.set(0.5); }}>
      <motion.div className={styles.sombra} style={{ x: sombraX, y: sombraY }} />
      {children}
      <motion.div className={styles.manga} style={{ rotateX: inclina ? rx : 0, rotateY: inclina ? ry : 0 }}>
        <motion.div className={styles.gira} animate={{ rotateY: virada ? 180 : 0 }} transition={MOLA}>
          <div className={`${styles.face} ${styles.frente}`}>
            {frente}
            {vivo && <CapaViva />}
            <div className={styles.desgaste} />
            <motion.div className={styles.reflexo} style={{ background: reflexo }} />
          </div>
          <div className={`${styles.face} ${styles.verso}`}>{verso}</div>
        </motion.div>
      </motion.div>
    </div>
  );
}

/** A luz que passeia devagar por cima da capa enquanto o disco toca. */
function CapaViva() {
  const reduzido = useReducedMotion();
  return <motion.div className={styles.viva} initial={{ opacity: 0 }}
    animate={reduzido ? { opacity: 1 } : { opacity: 1, backgroundPosition: ["0% 30%", "100% 70%", "0% 30%"] }}
    transition={{ opacity: { duration: 1.2 }, backgroundPosition: { duration: 14, repeat: Infinity, ease: "linear" } }} />;
}

/** A capa, como imagem: pelo proxy do app; sem imagem, o nome do disco em tipo grande. */
export function Capa({ src, titulo, artista }: { src: string | null; titulo: string; artista: string }) {
  const [falhou, setFalhou] = useState(false);
  useEffect(() => { setFalhou(false); }, [src]);
  if (!src || falhou) return <div className={styles.semCapa}><b>{titulo}</b><span>{artista}</span></div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img className={styles.capaImg} src={src} alt="" draggable={false} onError={() => setFalhou(true)} />;
}

/** O verso real da edição original; a imagem não veio, fica a contracapa escrita (`reserva`). */
export function VersoReal({ src, alt, reserva }: { src: string | null; alt: string; reserva: ReactNode }) {
  const [falhou, setFalhou] = useState(false);
  useEffect(() => { setFalhou(false); }, [src]);
  if (!src || falhou) return <>{reserva}</>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} draggable={false} onError={() => setFalhou(true)} />;
}

/** A contracapa escrita, pra quando a edição original não tem verso: a ficha no estilo do jornal. */
export function Contracapa({ titulo, artista, ano, faixas, ficha }: {
  titulo: string; artista: string; ano: number; faixas: Array<{ name: string; durationSec: number }>; ficha: Array<[string, string]>;
}) {
  const meio = Math.ceil(faixas.length / 2);
  const lados = [faixas.slice(0, meio), faixas.slice(meio)].filter((l) => l.length);
  return (
    <div className={styles.contracapa} style={{ backgroundImage: grao(0.9, 0.25) }}>
      <div className={styles.ccTopo}><b>{artista}</b><span>{ano}</span></div>
      <h3>{titulo}</h3>
      <div className={styles.ccLados}>
        {lados.map((fx, l) => (
          <div key={l}>
            <h4>Lado {l ? "B" : "A"}</h4>
            <ol start={l ? meio + 1 : 1}>{fx.map((f, k) => <li key={`${k}${f.name}`}><span>{f.name}</span><i>{mmss(f.durationSec)}</i></li>)}</ol>
          </div>
        ))}
      </div>
      <dl className={styles.ccFicha}>{ficha.map(([dt, dd]) => <div key={dt}><dt>{dt}</dt><dd>{dd}</dd></div>)}</dl>
    </div>
  );
}

/** Os créditos em linhas, na ordem de quem lê um encarte; o que a coleta não achou não vira linha. */
export function linhasDaFicha(ficha: Ficha | null): Array<[string, string]> {
  if (!ficha) return [];
  const linhas: Array<[string, string[]]> = [["Produção", ficha.producao], ["Estúdio", ficha.estudios], ["Gravação", ficha.gravacao], ["Mixagem", ficha.mixagem]];
  return linhas.flatMap(([nome, gente]) => gente.length ? [[nome, gente.join(", ")] as [string, string]] : []);
}

/** Quem fez o disco, na matéria do jornal: os créditos e quem tocou o quê. */
export function FichaTecnica({ ficha, className }: { ficha: Ficha; className?: string }) {
  return (
    <div className={className}><h3>Ficha técnica</h3><dl>
      {linhasDaFicha(ficha).map(([dt, dd]) => <div key={dt}><dt>{dt}</dt><dd>{dd}</dd></div>)}
      {ficha.musicos.map((m) => <div key={m.nome}><dt>{m.toca}</dt><dd>{m.nome}</dd></div>)}
    </dl></div>
  );
}

/**
 * O carimbo: desce de longe, bate com tranco de mola e a tinta falha onde o
 * papel não pegou. `bate` é quem sente o golpe (a folha treme); com `gotas`,
 * a tinta espirra. Assenta torto, sempre do mesmo jeito pro mesmo disco.
 */
export function Carimbo({ texto, sub, giro = -7, cor = "#b3261e", onBate, gotas = true, tam = 1, noite = false, className }: {
  texto: string; sub?: string; giro?: number; cor?: string; onBate?: () => void; gotas?: boolean; tam?: number; noite?: boolean; className?: string;
}) {
  const reduzido = useReducedMotion();
  const pingos = useMemo(() => {
    let h = 7; const r = () => { h = (h * 9301 + 49297) % 233280; return h / 233280; };
    return Array.from({ length: 16 }, (_, i) => ({ a: (i / 16) * Math.PI * 2 + r() * 0.3, d: 70 + r() * 90, s: 3 + r() * 7, e: 0.7 + r() * 0.6, t: 0.7 + r() * 0.3 }));
  }, []);
  const [bateu, setBateu] = useState(false);
  const avisa = useRef(onBate); avisa.current = onBate;
  useEffect(() => { const t = window.setTimeout(() => { setBateu(true); avisa.current?.(); }, reduzido ? 0 : 330); return () => window.clearTimeout(t); }, [reduzido]);
  return (
    <div className={`${styles.carimboPalco} ${className ?? ""}`} data-noite={noite || undefined} style={{ "--tam": tam } as CSSProperties} aria-hidden="true">
      <motion.div className={styles.carimbo} style={{ color: cor }}
        initial={reduzido ? false : { scale: 2.7, opacity: 0, y: -60, rotate: giro + 14 }}
        animate={{ scale: 1, opacity: 1, y: 0, rotate: giro }}
        transition={{ type: "spring", stiffness: 620, damping: 13.6, mass: 1.1, opacity: { duration: 0.12 } }}>
        <span className={styles.carimboTxt} style={{ filter: "url(#arc-tinta-carimbo)" }}>{texto}</span>
        {sub && <small style={{ filter: "url(#arc-tinta-carimbo)" }}>{sub}</small>}
      </motion.div>
      {bateu && gotas && !reduzido && pingos.map((g, i) => (
        <motion.i key={i} className={styles.gota} style={{ background: cor, width: g.s, height: g.s * g.e }}
          initial={{ x: 0, y: 0, opacity: 0.9, scale: 1 }} animate={{ x: Math.cos(g.a) * g.d, y: Math.sin(g.a) * g.d * 0.6, opacity: 0, scale: 0.4 }}
          transition={{ duration: g.t, ease: [0.16, 1, 0.3, 1] }} />
      ))}
    </div>
  );
}

/** Um círculo feito à mão, de uma volta e um pouco, sempre igual pra mesma semente. */
function rodaPath(semente: string, cx: number, cy: number, rx: number, ry: number) {
  let h = 2166136261; for (const c of semente) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const r = () => { h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h >>> 0) % 1000) / 1000; };
  const a0 = -Math.PI * (0.55 + r() * 0.3), voltas = 1.1 + r() * 0.08, fase = r() * 6, pts: string[] = [];
  for (let k = 0; k <= 48; k++) {
    const t = k / 48, a = a0 + t * voltas * Math.PI * 2, m = 0.965 + t * 0.06 + Math.sin(a * 2 + fase) * 0.018;
    pts.push(`${(cx + Math.cos(a) * rx * m).toFixed(1)} ${(cy + Math.sin(a) * ry * m).toFixed(1)}`);
  }
  return `M${pts.join(" L")}`;
}

/**
 * A caneta que contorna uma caixa (o placar, o dia, a capa) mora dentro dela:
 * um SVG que estica com o elemento, sem medida nenhuma, e por isso nunca sai
 * do lugar. Quem usa põe `position: relative` no pai.
 */
export function Roda({ semente, ativo = true, folga = 8, espessura = 2.6, atraso = 0.2, cor = "currentColor", className }: {
  semente: string; ativo?: boolean; folga?: number; espessura?: number; atraso?: number; cor?: string; className?: string;
}) {
  const reduzido = useReducedMotion();
  return (
    <AnimatePresence>
      {ativo && (
        <motion.svg key="roda" className={`${styles.roda} ${className ?? ""}`} style={{ left: -folga, top: -folga, width: `calc(100% + ${2 * folga}px)`, height: `calc(100% + ${2 * folga}px)` }}
          viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" exit={{ opacity: 0 }}>
          <motion.path d={rodaPath(semente, 50, 50, 47, 46)} stroke={cor} strokeWidth={espessura} vectorEffect="non-scaling-stroke" strokeLinecap="round" fill="none"
            initial={reduzido ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: atraso, duration: 0.75, ease: [0.65, 0, 0.35, 1] }} />
        </motion.svg>
      )}
    </AnimatePresence>
  );
}

/** Texto que entra palavra por palavra, como tinta assentando no papel. */
export function Tinta({ texto, atraso = 0, passo = 0.028, className }: { texto: string; atraso?: number; passo?: number; className?: string }) {
  const reduzido = useReducedMotion();
  const [leve] = useState(aparelhoLeve);
  if (reduzido) return <span className={className}>{texto}</span>;
  const pal = texto.split(/(\s+)/);
  // no aparelho leve a palavra chega sem o desfoque: um filtro por palavra, a cada quadro, travava a troca de faixa
  const de = leve ? { opacity: 0, y: 6 } : { opacity: 0, y: 6, filter: "blur(3px)" }, para = leve ? { opacity: 1, y: 0 } : { opacity: 1, y: 0, filter: "blur(0px)" };
  return (
    <span className={className}>
      {pal.map((p, i) => (/^\s+$/.test(p) ? p : (
        <motion.span key={`${i}${p}`} className={styles.palavra} initial={de} animate={para}
          transition={{ type: "spring", stiffness: 140, damping: 20, delay: atraso + i * passo }}>{p}</motion.span>
      )))}
    </span>
  );
}

/** Um relógio mm:ss lido de um MotionValue, sem rerender. */
export function Relogio({ valor, className }: { valor: MotionValue<number>; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => valor.on("change", (v) => { if (ref.current) ref.current.textContent = mmss(v); }), [valor]);
  return <span ref={ref} className={className}>{mmss(valor.get())}</span>;
}

export const NOTAS = ["fraco", "tem seus momentos", "bom", "ótimo", "obra-prima"];
