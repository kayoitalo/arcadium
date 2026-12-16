import { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { motion, AnimatePresence, useMotionValue, useSpring, useTransform, useAnimationFrame, useMotionTemplate } from "framer-motion";
import { capa, grao } from "./capas.js";
import { mmss, dois, total } from "./data.js";

/* ───────── ajustes ao vivo ───────── */
export const PADRAO = { rigidez: 170, amortecimento: 22, rpm: 33.3, tempo: 1, luz: 1, grao: 0.6, parallax: 1 };
const Ajuste = createContext({ ...PADRAO, mola: { type: "spring", stiffness: 170, damping: 22 } });
export const useAjuste = () => useContext(Ajuste);
export function AjusteProvider({ valor, children }) {
  const v = useMemo(() => ({ ...valor, mola: { type: "spring", stiffness: valor.rigidez, damping: valor.amortecimento, mass: 1 } }), [valor]);
  return <Ajuste.Provider value={v}>{children}</Ajuste.Provider>;
}

/* ───────── o toca-discos simulado ───────── */
export function usePlayer(faixas, { inicio = 1, pos0 = 40, tempo = 1, onFim } = {}) {
  const [index, setIndex] = useState(inicio);
  const [tocando, setTocando] = useState(true);
  const [ouvidas, setOuvidas] = useState(() => new Set(Array.from({ length: inicio }, (_, i) => i)));
  const [fechado, setFechado] = useState(false);
  const pos = useMotionValue(pos0);
  const ref = useRef({}); ref.current = { index, tocando, tempo, faixas, onFim };
  useAnimationFrame((_, dt) => {
    const { index, tocando, tempo, faixas } = ref.current, f = faixas[index];
    if (!tocando || !f) return;
    let p = pos.get() + (Math.min(dt, 100) / 1000) * tempo;
    if (p >= f.d) {
      setOuvidas((o) => new Set(o).add(index));
      if (index + 1 < faixas.length) { ref.current.index = index + 1; setIndex(index + 1); p = 0; }
      else { p = f.d; setTocando(false); setFechado(true); ref.current.onFim?.(); }
    }
    pos.set(p);
  });
  const ir = useCallback((i) => { setIndex(i); pos.set(0); setTocando(true); setFechado(false); }, [pos]);
  const fechar = useCallback(() => {
    setOuvidas(new Set(faixas.map((_, i) => i))); setIndex(faixas.length - 1); pos.set(faixas[faixas.length - 1].d);
    setTocando(false); setFechado(true); ref.current.onFim?.();
  }, [faixas, pos]);
  const zerar = useCallback((i = 0) => { setOuvidas(new Set(Array.from({ length: i }, (_, k) => k))); setIndex(i); pos.set(0); setFechado(false); setTocando(true); }, [pos]);
  const antes = useMemo(() => faixas.slice(0, index).reduce((s, f) => s + f.d, 0), [faixas, index]);
  const decorrido = useTransform(pos, (p) => antes + p);
  return { index, tocando, ouvidas, fechado, pos, decorrido, total: total(faixas), alternar: () => setTocando((t) => !t), ir, fechar, zerar, proxima: () => ir(Math.min(faixas.length - 1, index + 1)) };
}

/* ───────── filtros SVG (tinta, papel) ───────── */
export function Filtros() {
  return (
    <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
      <defs>
        {/* carimbo: a tinta não pega por igual e a borda come */}
        <filter id="tinta-carimbo" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="t" />
          <feDisplacementMap in="SourceGraphic" in2="t" scale="3.2" result="d" />
          <feTurbulence type="fractalNoise" baseFrequency="0.06 0.5" numOctaves="3" seed="11" result="falhas" />
          <feColorMatrix in="falhas" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.4 1.5" result="mascara" />
          <feComposite in="d" in2="mascara" operator="in" />
        </filter>
        {/* tinta de caneta que espalha no papel */}
        <filter id="tinta-papel" x="-5%" y="-20%" width="110%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="2" result="t" />
          <feDisplacementMap in="SourceGraphic" in2="t" scale="1.4" />
        </filter>
      </defs>
    </svg>
  );
}

/* ───────── o vinil ───────── */
// gira com inércia de prato: sobe em ~1 s e desce devagar; o brilho não gira junto
export function Vinil({ tam = 360, tocando, rotulo = "#c9a33a", titulo = "", lado = "Lado A", luzX, style, className, selo }) {
  const { rpm } = useAjuste();
  const ang = useMotionValue(0), vel = useRef(0);
  useAnimationFrame((_, dt) => {
    const alvo = tocando ? rpm * 6 : 0, k = tocando ? 0.0028 : 0.0011;
    vel.current += (alvo - vel.current) * Math.min(1, dt * k);
    ang.set((ang.get() + (vel.current * dt) / 1000) % 360);
  });
  const fallback = useMotionValue(0.5);
  const brilho = useTransform(luzX ?? fallback, [0, 1], [-60, 60]);
  const conic = useMotionTemplate`conic-gradient(from ${brilho}deg at 50% 50%, transparent 0deg, rgba(255,255,255,.16) 14deg, rgba(255,255,255,.02) 34deg, transparent 60deg, transparent 180deg, rgba(255,255,255,.13) 194deg, rgba(255,255,255,.02) 214deg, transparent 240deg)`;
  return (
    <div className={`vinil ${className ?? ""}`} style={{ width: tam, height: tam, ...style }} aria-hidden="true">
      <motion.div className="vinil-disco" style={{ rotate: ang }}>
        <div className="vinil-rotulo" data-selo={selo ? true : undefined} style={selo ? undefined : { background: `radial-gradient(circle at 40% 35%, color-mix(in srgb, ${rotulo} 80%, #fff), ${rotulo} 60%, color-mix(in srgb, ${rotulo} 70%, #000))` }}>
          {selo && <img className="vinil-selo" src={selo} alt="" draggable="false" />}
          <span className="vinil-t">{titulo}</span>
          <span className="vinil-l">{lado} · 33⅓</span>
          <i className="vinil-furo" />
        </div>
      </motion.div>
      <motion.div className="vinil-brilho" style={{ background: conic }} />
    </div>
  );
}

/* ───────── a manga: capa na frente, contracapa atrás ───────── */
export function Manga({ album, virada, verso, tam = 420, inclina = true, vivo = false, children, className, onLuz, forca = 1, img }) {
  const { mola, parallax, luz } = useAjuste();
  const mx = useMotionValue(0.5), my = useMotionValue(0.5);
  const sx = useSpring(mx, { stiffness: 120, damping: 18 }), sy = useSpring(my, { stiffness: 120, damping: 18 });
  const rx = useTransform(sy, [0, 1], [7 * parallax * forca, -7 * parallax * forca]), ry = useTransform(sx, [0, 1], [-9 * parallax * forca, 9 * parallax * forca]);
  const gx = useTransform(sx, (v) => `${v * 100}%`), gy = useTransform(sy, (v) => `${v * 100}%`);
  const sheen = useMotionTemplate`radial-gradient(120% 90% at ${gx} ${gy}, rgba(255,250,240,${0.22 * luz}), rgba(255,250,240,0) 48%)`;
  const sombraX = useTransform(sx, [0, 1], [18, -18]), sombraY = useTransform(sy, [0, 1], [26, 6]);
  useEffect(() => { onLuz?.(sx); }, [onLuz, sx]);
  const mover = (e) => { if (!inclina) return; const r = e.currentTarget.getBoundingClientRect(); mx.set((e.clientX - r.left) / r.width); my.set((e.clientY - r.top) / r.height); };
  const sair = () => { mx.set(0.5); my.set(0.5); };
  return (
    <div className={`manga-palco ${className ?? ""}`} style={{ width: tam, height: tam }} onPointerMove={mover} onPointerLeave={sair}>
      <motion.div className="manga-sombra" style={{ x: sombraX, y: sombraY }} />
      {children}
      <motion.div className="manga" style={{ rotateX: rx, rotateY: ry }}>
        <motion.div className="manga-gira" animate={{ rotateY: virada ? 180 : 0 }} transition={mola}>
          <div className="manga-face frente">
            <img src={img ?? capa(album)} alt={`Capa de ${album.titulo}`} draggable="false" />
            {vivo && <CapaViva />}
            <div className="manga-desgaste" />
            <motion.div className="manga-brilho" style={{ background: sheen }} />
          </div>
          <div className="manga-face verso">{verso}</div>
        </motion.div>
      </motion.div>
    </div>
  );
}

/** A capa "animada" do ao vivo: uma luz que passeia devagar por cima, como o loop .m3u8 faria. */
function CapaViva() {
  return <motion.div className="capa-viva" initial={{ opacity: 0 }} animate={{ opacity: 1, backgroundPosition: ["0% 30%", "100% 70%", "0% 30%"] }} transition={{ opacity: { duration: 1.2 }, backgroundPosition: { duration: 14, repeat: Infinity, ease: "linear" } }} />;
}

/** A contracapa tipográfica: ficha técnica no estilo do jornal. */
export function Verso({ album }) {
  const meio = Math.ceil(album.faixas.length / 2);
  const lados = [album.faixas.slice(0, meio), album.faixas.slice(meio)];
  return (
    <div className="contracapa" style={{ backgroundImage: grao(0.9, 0.25) }}>
      <div className="cc-topo"><b>{album.artista}</b><span>{album.ano}</span></div>
      <h3>{album.titulo}</h3>
      <div className="cc-lados">
        {lados.map((fx, l) => (
          <div key={l}>
            <h4>Lado {l ? "B" : "A"}</h4>
            <ol start={l ? meio + 1 : 1}>{fx.map((f) => <li key={f.n}><span>{f.n}</span><i>{mmss(f.d)}</i></li>)}</ol>
          </div>
        ))}
      </div>
      <dl className="cc-ficha">
        <div><dt>Gravadora</dt><dd>{album.gravadora}</dd></div>
        <div><dt>Gravado em</dt><dd>{album.estudio}</dd></div>
        <div><dt>Produção</dt><dd>{album.produtor}</dd></div>
        {album.engenheiro && <div><dt>Engenharia</dt><dd>{album.engenheiro}</dd></div>}
        <div><dt>Duração</dt><dd>{mmss(total(album.faixas))}</dd></div>
      </dl>
    </div>
  );
}

/* ───────── o carimbo ───────── */
// desce de longe, bate com tranco de mola, espirra tinta; a folha sente o golpe
export function Carimbo({ texto = "fechado", sub, giro = -7, cor = "#b3261e", onBate, tam = 1 }) {
  const { amortecimento } = useAjuste();
  const gotas = useMemo(() => Array.from({ length: 16 }, (_, i) => ({ a: (i / 16) * Math.PI * 2 + Math.random() * 0.3, d: 70 + Math.random() * 90, s: 3 + Math.random() * 7 })), []);
  const [bateu, setBateu] = useState(false);
  useEffect(() => { const t = setTimeout(() => { setBateu(true); onBate?.(); }, 330); return () => clearTimeout(t); }, []); // eslint-disable-line
  return (
    <div className="carimbo-palco" style={{ "--tam": tam }}>
      <motion.div className="carimbo" style={{ color: cor, rotate: giro }}
        initial={{ scale: 2.7, opacity: 0, y: -60, rotate: giro + 14 }}
        animate={{ scale: 1, opacity: 1, y: 0, rotate: giro }}
        transition={{ type: "spring", stiffness: 620, damping: Math.max(9, amortecimento * 0.62), mass: 1.1, opacity: { duration: 0.12 } }}>
        <span className="carimbo-txt" style={{ filter: "url(#tinta-carimbo)" }}>{texto}</span>
        {sub && <small style={{ filter: "url(#tinta-carimbo)" }}>{sub}</small>}
      </motion.div>
      {bateu && gotas.map((g, i) => (
        <motion.i key={i} className="gota" style={{ background: cor, width: g.s, height: g.s * (0.7 + Math.random() * 0.6) }}
          initial={{ x: 0, y: 0, opacity: 0.9, scale: 1 }} animate={{ x: Math.cos(g.a) * g.d, y: Math.sin(g.a) * g.d * 0.6, opacity: 0, scale: 0.4 }}
          transition={{ duration: 0.7 + Math.random() * 0.3, ease: [0.16, 1, 0.3, 1] }} />
      ))}
    </div>
  );
}

/* ───────── o painel de ajuste (canto da tela) ───────── */
const FADERS = [
  ["rigidez", "Rigidez da mola", 40, 600, 1],
  ["amortecimento", "Amortecimento", 4, 60, 1],
  ["rpm", "Giro do disco (rpm)", 0, 78, 0.1],
  ["tempo", "Velocidade da escuta", 1, 90, 1],
  ["luz", "Intensidade da luz", 0, 2, 0.05],
  ["grao", "Grão do papel", 0, 1.2, 0.05],
  ["parallax", "Inclinação ao mouse", 0, 2, 0.05],
];
export function Painel({ ajuste, setAjuste, acoes, aberto: ab0 = false }) {
  const [aberto, setAberto] = useState(ab0);
  return (
    <aside className="painel" data-aberto={aberto || undefined}>
      <button type="button" className="painel-aba" onClick={() => setAberto((a) => !a)} aria-expanded={aberto}>
        <span className="painel-led" />mesa de ajuste
      </button>
      <AnimatePresence initial={false}>
        {aberto && (
          <motion.div className="painel-corpo" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 30 }}>
            <div className="painel-acoes">
              {acoes.map((a) => <button key={a.rotulo} type="button" className="tecla" aria-pressed={a.ligado ?? undefined} onClick={a.fazer}>{a.rotulo}</button>)}
            </div>
            {FADERS.map(([k, rot, min, max, step]) => (
              <label key={k} className="fader">
                <span>{rot}<b>{k === "tempo" ? `${ajuste[k]}×` : Number(ajuste[k]).toFixed(step < 1 ? (step < 0.1 ? 2 : 1) : 0)}</b></span>
                <input type="range" min={min} max={max} step={step} value={ajuste[k]} onChange={(e) => setAjuste((a) => ({ ...a, [k]: Number(e.target.value) }))} />
              </label>
            ))}
            <button type="button" className="painel-zera" onClick={() => setAjuste(PADRAO)}>voltar ao padrão</button>
          </motion.div>
        )}
      </AnimatePresence>
    </aside>
  );
}

/** Texto que entra palavra por palavra, como tinta assentando no papel. */
export function Tinta({ texto, atraso = 0, passo = 0.028, className }) {
  const pal = texto.split(/(\s+)/);
  return (
    <span className={className}>
      {pal.map((p, i) => /^\s+$/.test(p) ? p : (
        <motion.span key={`${i}${p}`} className="tinta-p" initial={{ opacity: 0, y: 6, filter: "blur(3px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ type: "spring", stiffness: 140, damping: 20, delay: atraso + i * passo }}>{p}</motion.span>
      ))}
    </span>
  );
}

/** Um número que corre até o valor (mm:ss) a partir de um MotionValue, sem rerender. */
export function Relogio({ valor, className }) {
  const ref = useRef(null);
  useEffect(() => valor.on("change", (v) => { if (ref.current) ref.current.textContent = mmss(v); }), [valor]);
  return <span ref={ref} className={className}>{mmss(valor.get())}</span>;
}
export { dois, mmss };
