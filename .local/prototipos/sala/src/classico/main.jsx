import { StrictMode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { animate, motion, AnimatePresence, MotionConfig, useMotionValue, useSpring, useTransform, useAnimationFrame, useAnimationControls, useMotionTemplate } from "framer-motion";
import { ATIVOS, ESTANTE, GENERO, mmss, dois, total } from "../shared/data.js";
import { capa, grao } from "../shared/capas.js";
import { AjusteProvider, PADRAO, Painel, Filtros, Vinil, Manga, Verso, Carimbo, usePlayer, useAjuste, Relogio, Tinta } from "../shared/kit.jsx";

const SALA_URL = window.SALA_URL || "#";
const TACADA = { "dark-side": ["Do coração ao ", "coração", ""], "kind-of-blue": ["Tudo ", "de primeira", ""], "acabou-chorare": ["Acabou o choro, ", "é festa", ""] };
const TACADAS = new Set(["kind-of-blue", "whats-going-on", "love-supreme", "revolver", "illmatic", "acabou-chorare"]);
const VARIANTES = [
  ["1", "A tira no visor", "a barra do visor ganha um trecho por faixa, com as quebras e as três"],
  ["2", "Os lados do disco", "no lugar da tira, o vinil visto de cima: cada faixa um sulco, o braço onde a agulha está"],
];
const varDoHash = () => (location.hash.slice(1) === "2" ? "2" : "1");

function App() {
  const [ajuste, setAjuste] = useState(PADRAO);
  const [variante, setVariante] = useState(varDoHash);
  const [ai, setAi] = useState(0);
  const [contempla, setContempla] = useState(false);
  const [todas, setTodas] = useState(false);
  const [medida, setMedida] = useState(false);
  const [festa, setFesta] = useState(0);
  const [quebra, setQuebra] = useState(0);
  useEffect(() => { const f = () => setVariante(varDoHash()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  const album = ATIVOS[ai];
  return (
    <MotionConfig reducedMotion="user">
      <AjusteProvider valor={ajuste}>
        <Filtros />
        <nav className="vers" aria-label="Versões">
          <b>O Clássico, rodada 2</b>
          <i>capa A+B, sem a tira · capas desenhadas aqui, no app entra a capa real</i>
        </nav>
        <Folha key={album.key} album={album} variante={variante} contempla={contempla} festa={festa} quebra={quebra} todas={todas} medida={medida} />
        <Painel ajuste={ajuste} setAjuste={setAjuste} acoes={[
          { rotulo: "Disparar disco fechado", fazer: () => setFesta((n) => n + 1) },
          { rotulo: "Alternar álbum ativo", fazer: () => setAi((i) => (i + 1) % ATIVOS.length) },
          { rotulo: "Simular uma quebra", fazer: () => setQuebra((n) => n + 1) },
          { rotulo: "Abrir todas as notas", fazer: () => setTodas((t) => !t), ligado: todas },
          { rotulo: "Mostrar a medida da caneta", fazer: () => setMedida((m) => !m), ligado: medida },
          { rotulo: "Modo contemplação", fazer: () => setContempla((c) => !c), ligado: contempla },
        ]} />
      </AjusteProvider>
    </MotionConfig>
  );
}

function Folha({ album, variante, contempla, festa, quebra, todas, medida }) {
  const aj = useAjuste();
  const [fechou, setFechou] = useState(false);
  const p = usePlayer(album.faixas, { inicio: 1, pos0: 52, tempo: aj.tempo, onFim: () => setFechou(true) });
  // as quebras: onde a escuta parou, faixa e ponto dela
  const [quebras, setQuebras] = useState([]);
  const marcaQuebra = () => setQuebras((q) => [...q, { i: p.index, frac: Math.min(0.98, p.pos.get() / album.faixas[p.index].d) }]);
  const pausar = () => { if (p.tocando) marcaQuebra(); p.alternar(); };
  const f0 = useRef(festa), q0 = useRef(quebra);
  useEffect(() => { if (festa !== f0.current) { f0.current = festa; p.fechar(); } }, [festa]); // eslint-disable-line
  useEffect(() => { if (quebra !== q0.current) { q0.current = quebra; marcaQuebra(); } }, [quebra]); // eslint-disable-line
  const [virada, setVirada] = useState(false);
  const [sala, setSala] = useState(null);
  const folha = useAnimationControls();
  const bate = () => folha.start({ x: [0, -7, 6, -3, 1, 0], y: [0, 3, -2, 1, 0], rotate: [0, -0.25, 0.18, 0], transition: { duration: 0.42, ease: "easeOut" } });
  const tinta = `color-mix(in srgb, #ebe6da 94%, ${album.pal[2]})`;
  const vivo = p.tocando && !fechou;
  const manchete = fechou ? TACADA[album.key] : album.manchete;
  const prog = useTransform(p.decorrido, (v) => v / p.total);

  return (
    <motion.main className="folha" animate={folha} style={{ "--folha": tinta, backgroundImage: grao(0.9, 0.18 * aj.grao) }} data-contempla={contempla || undefined} data-medida={medida || undefined}>
      <header className="cabeca apaga">
        <div className="orelha"><span>Ano I</span><span>edição nº</span><b>312</b></div>
        <h1 className="masthead">O Clássico</h1>
        <div className="orelha dir"><span>Preço</span><b>{Math.round(p.total / 60)}′</b><span>minutos</span></div>
      </header>
      <div className="datas apaga"><span>Terça-feira, 15 de dezembro de 2026</span><span>Caderno de {GENERO[album.genero]}</span></div>
      <Ticker album={album} p={p} vivo={vivo} fechou={fechou} onSala={(e) => setSala(e.currentTarget.getBoundingClientRect())} />

      <div className="grade">
        <article className="lead">
          <span className="chapeu apaga">{fechou ? "Fechou o disco" : "O disco de hoje"}</span>
          <Manchete partes={manchete} fechou={fechou} medida={medida} />
          <p className="fina apaga">{album.fina}</p>
          <div className="corpo">
            <div className="col-capa">
              <figure className="capa-fig">
                <CapaEstudio album={album} virada={virada} vivo={vivo} prog={prog} />
                <AnimatePresence>{fechou && <Carimbo key="c" texto="fechado" sub="15 · dez · 2026" onBate={bate} giro={-8} tam={0.9} />}</AnimatePresence>
                <figcaption className="apaga">{album.titulo}, {album.artista}, {album.ano}. <span className="dica">Puxa o disco pela borda.</span></figcaption>
              </figure>
              <div className="botoes-capa">
                <button type="button" className="fio" onClick={() => setVirada((v) => !v)}>{virada ? "ver a capa" : "virar capa"}</button>
                <button type="button" className="fio forte" onClick={(e) => setSala(e.currentTarget.getBoundingClientRect())}>entrar na sala</button>
              </div>
              <Visor album={album} p={p} pausar={pausar} quebras={quebras} comFaixas={false} />
              <aside className="naoperde apaga">
                <h3>{fechou ? "As três que fizeram o disco" : "As três que tu não pode perder"}</h3>
                <ol>{Object.entries(album.tres).map(([n, por]) => { const i = album.faixas.findIndex((f) => f.n === n); return <li key={n}><span className="nn">{dois(i + 1)}</span><p><b>{n}</b>, {por}.</p></li>; })}</ol>
              </aside>
            </div>
            <div className="materia apaga">
              <p className="assina">Do amigo</p>
              <p className="abre">{album.abre}</p>
              {album.secoes.map(([t, x]) => <div key={t}><h3>{t}</h3><p>{x}</p></div>)}
              <h3>Pra contar na roda</h3>
              <ul className="curiosidades">{album.curiosidades.map(([, x]) => <li key={x}>{x}</li>)}</ul>
            </div>
          </div>
        </article>

        <aside className="lateral">
          <section className="boletim-sec"><h2>Boletim das faixas</h2><Boletim album={album} p={p} todas={todas} quebras={quebras} /></section>
          <section className="apaga"><h2>Placar do dia</h2><Placar p={p} album={album} quebras={quebras.length} fechou={fechou} medida={medida} /></section>
          <section className="apaga"><CartaoMes medida={medida} /></section>
        </aside>
      </div>

      <AnimatePresence>{sala && <PortaSala key="sala" de={sala} album={album} onVolta={() => setSala(null)} />}</AnimatePresence>
    </motion.main>
  );
}

/* ═════════ a caneta ═════════
   Duas regras pra ela nunca sair do lugar:
   1. o que contorna uma caixa (placar, dia, capa) mora dentro da caixa: anda junto, sem medir nada;
   2. o que segue texto de várias linhas (o grifo da manchete) mede as linhas do próprio texto
      e mede de novo quando o bloco dele muda de tamanho ou a fonte chega. */

/** Linhas de um trecho inline, relativas ao bloco que o contém; juntando os pedaços da mesma linha. */
function useLinhas(blocoRef, alvoRef, chave) {
  const [linhas, setLinhas] = useState([]);
  useLayoutEffect(() => {
    const bloco = blocoRef.current, alvo = alvoRef.current; if (!bloco || !alvo) return;
    let t = 0;
    const mede = () => {
      const o = bloco.getBoundingClientRect(), rs = [...alvo.getClientRects()].filter((r) => r.width > 2);
      const out = [];
      for (const r of rs) {
        const y = r.top - o.top, l = out.find((x) => Math.abs(x.y + x.h / 2 - (y + r.height / 2)) < r.height / 2);
        if (l) { const x2 = Math.max(l.x + l.w, r.right - o.left); l.x = Math.min(l.x, r.left - o.left); l.w = x2 - l.x; }
        else out.push({ x: r.left - o.left, y, w: r.width, h: r.height });
      }
      setLinhas((ant) => (JSON.stringify(ant) === JSON.stringify(out) ? ant : out));
    };
    const agenda = () => { clearTimeout(t); t = setTimeout(mede, 90); };
    mede();
    const ro = new ResizeObserver(agenda); ro.observe(bloco);
    document.fonts?.ready.then(mede);
    return () => { ro.disconnect(); clearTimeout(t); };
  }, [chave]); // eslint-disable-line
  return linhas;
}

function Manchete({ partes, fechou, medida }) {
  const h2 = useRef(null), mk = useRef(null), tudo = useRef(null);
  const chave = partes.join("|");
  const linhas = useLinhas(h2, mk, chave);
  const todasLinhas = useLinhas(h2, tudo, chave);
  const uni = todasLinhas.length ? { x: Math.min(...todasLinhas.map((l) => l.x)), y: Math.min(...todasLinhas.map((l) => l.y)), x2: Math.max(...todasLinhas.map((l) => l.x + l.w)), y2: Math.max(...todasLinhas.map((l) => l.y + l.h)) } : null;
  return (
    <h2 ref={h2} className="manchete apaga" key={chave}>
      <svg className="tinta-caneta baixo" aria-hidden="true">
        {linhas.map((l, k) => (
          <motion.path key={k} d={`M${l.x - 6} ${l.y + l.h * 0.6} C ${l.x + l.w * 0.3} ${l.y + l.h * 0.54}, ${l.x + l.w * 0.65} ${l.y + l.h * 0.66}, ${l.x + l.w + 6} ${l.y + l.h * 0.57}`}
            stroke="#f3d31b" strokeWidth={l.h * 0.44} strokeLinecap="round" fill="none" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 0.75 + k * 0.35, duration: 0.55, ease: [0.65, 0, 0.35, 1] }} />
        ))}
      </svg>
      <span ref={tudo}>
        <Tinta texto={partes[0]} passo={0.04} />
        <mark ref={mk}><Tinta texto={partes[1]} atraso={0.25} passo={0.05} /></mark>
        {partes[2]}
      </span>
      <svg className="tinta-caneta cima" aria-hidden="true">
        {fechou && uni && (() => { const cx = (uni.x + uni.x2) / 2, cy = (uni.y + uni.y2) / 2, rx = (uni.x2 - uni.x) / 2 + 12, ry = (uni.y2 - uni.y) / 2 + 14; return (
          <g>
            <motion.path d={rodaPath(`m${chave}`, cx, cy, rx, ry)} stroke="#161513" strokeWidth="4" strokeLinecap="round" fill="none" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: 1.3, duration: 0.9, ease: [0.65, 0, 0.35, 1] }} />
            <motion.text x={uni.x2 - 30} y={uni.y - 6} className="grito" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 2.1, duration: 0.2 }}>extra!</motion.text>
          </g>); })()}
        {medida && [...linhas, ...todasLinhas].map((l, k) => <rect key={`m${k}`} x={l.x} y={l.y} width={l.w} height={l.h} className="medida" />)}
      </svg>
    </h2>
  );
}

/** Um círculo feito à mão, de uma volta e um pouco, sempre igual pra mesma semente. */
function rodaPath(semente, cx, cy, rx, ry) {
  let h = 2166136261; for (const c of semente) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const r = () => { h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h >>> 0) % 1000) / 1000; };
  const a0 = -Math.PI * (0.55 + r() * 0.3), voltas = 1.1 + r() * 0.08, fase = r() * 6, pts = [];
  for (let k = 0; k <= 48; k++) {
    const t = k / 48, a = a0 + t * voltas * Math.PI * 2, m = 0.965 + t * 0.06 + Math.sin(a * 2 + fase) * 0.018;
    pts.push(`${(cx + Math.cos(a) * rx * m).toFixed(1)} ${(cy + Math.sin(a) * ry * m).toFixed(1)}`);
  }
  return `M${pts.join(" L")}`;
}
/** A roda presa numa caixa: o SVG mora dentro do elemento e estica com ele. */
function Roda({ semente, ativo = true, folga = 8, espessura = 2.6, atraso = 0.2, cor = "#161513" }) {
  return (
    <AnimatePresence>
      {ativo && (
        <motion.svg className="roda" style={{ left: -folga, top: -folga, width: `calc(100% + ${2 * folga}px)`, height: `calc(100% + ${2 * folga}px)` }} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" exit={{ opacity: 0 }}>
          <motion.path d={rodaPath(semente, 50, 50, 47, 46)} stroke={cor} strokeWidth={espessura} vectorEffect="non-scaling-stroke" strokeLinecap="round" fill="none"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ delay: atraso, duration: 0.75, ease: [0.65, 0, 0.35, 1] }} />
        </motion.svg>
      )}
    </AnimatePresence>
  );
}

/* ── ticker ── */
function Ticker({ album, p, vivo, fechou, onSala }) {
  const x = useMotionValue(0), ref = useRef(null), parado = useRef(false);
  useAnimationFrame((_, dt) => { if (parado.current || !ref.current) return; const w = ref.current.firstElementChild?.offsetWidth || 1; let v = x.get() - dt * 0.05; if (v <= -w) v += w; x.set(v); });
  const f = album.faixas[p.index];
  const linhas = [fechou ? `${album.titulo} terminou` : `No ar: ${dois(p.index + 1)} ${f.n}`, `Placar do dia: ${p.ouvidas.size} de ${album.faixas.length} faixas`, "Sequência: 14 dias seguidos", "Os que ninguém discute: 11 de 18", "Amanhã nas bancas: Animals"];
  return (
    <div className="ticker">
      <button type="button" className="aovivo" data-ao={vivo || undefined} onClick={onSala} title="Entrar na Sala de Escuta">
        <i />{vivo ? "ao vivo" : fechou ? "fechado" : "pausado"}<span>sala</span>
      </button>
      <div className="corre" onPointerEnter={() => { parado.current = true; }} onPointerLeave={() => { parado.current = false; }}>
        <motion.div ref={ref} className="trilho" style={{ x }}>{[0, 1].map((g) => <div key={g}>{linhas.map((l) => <span key={l}>{l}</span>)}</div>)}</motion.div>
      </div>
    </div>
  );
}

/* ── a capa: o estúdio da A com a luz e o vinil de puxar da B ── */
function CapaEstudio({ album, virada, vivo, prog }) {
  const { mola, luz } = useAjuste();
  const cena = useRef(null);
  const [larg, setLarg] = useState(300);
  useLayoutEffect(() => { const el = cena.current; if (!el) return; setLarg(el.offsetWidth); const ro = new ResizeObserver(() => setLarg(el.offsetWidth)); ro.observe(el); return () => ro.disconnect(); }, []);
  // a luz do estúdio segue o mouse, devagar, como refletor que alguém ajeita
  const lx = useMotionValue(0.36), ly = useMotionValue(0.42);
  const slx = useSpring(lx, { stiffness: 40, damping: 16 }), sly = useSpring(ly, { stiffness: 40, damping: 16 });
  const px = useTransform(slx, (v) => `${v * 100}%`), py = useTransform(sly, (v) => `${v * 100}%`);
  const holofote = useMotionTemplate`radial-gradient(58% 68% at ${px} ${py}, rgba(255,250,240,${0.46 * luz}), rgba(255,250,240,0) 70%)`;
  const brilhoVinil = useTransform(slx, [0.2, 0.65], [0, 1]);
  // o vinil: sai sozinho quando toca, volta quando pausa; a mão pode puxar ou empurrar
  const x = useMotionValue(30);
  const [fora, setFora] = useState(vivo);
  useEffect(() => { setFora(vivo); }, [vivo]);
  useEffect(() => { const ctl = animate(x, larg * (virada ? 0.04 : fora ? 0.46 : 0.1), { ...mola, stiffness: mola.stiffness * 0.5 }); return () => ctl.stop(); }, [fora, virada, larg, mola]); // eslint-disable-line
  const pontos = useTransform(prog, [0, 1], [0.5, 0]);
  return (
    <div className="estudio" onPointerMove={(e) => { const r = e.currentTarget.getBoundingClientRect(); lx.set(0.2 + ((e.clientX - r.left) / r.width) * 0.45); ly.set(0.25 + ((e.clientY - r.top) / r.height) * 0.35); }} onPointerLeave={() => { lx.set(0.36); ly.set(0.42); }}>
      <motion.div className="estudio-luz" style={{ background: holofote }} />
      <div className="estudio-cena" ref={cena}>
        <motion.div className="vinil-trilho" style={{ x }} drag="x" dragConstraints={{ left: larg * 0.02, right: larg * 0.62 }} dragElastic={0.08} dragMomentum={false}
          onDragEnd={() => setFora(x.get() > larg * 0.26)} whileTap={{ cursor: "grabbing" }} aria-label="Vinil: arrasta pra puxar ou guardar">
          <Vinil tam="100%" tocando={vivo && fora} rotulo={album.pal[3]} titulo={album.titulo} luzX={brilhoVinil} />
        </motion.div>
        <div className="manga-fiel"><Manga album={album} virada={virada} verso={<Verso album={album} />} tam="100%" vivo={vivo} forca={0.45} /></div>
        <motion.div className="retícula" style={{ opacity: pontos }} aria-hidden="true" />
      </div>
    </div>
  );
}

/* ── o visor ── */
function Visor({ album, p, pausar, quebras, comFaixas }) {
  const { mola } = useAjuste();
  const [embed, setEmbed] = useState(false);
  const [mira, setMira] = useState(null);
  const f = album.faixas[p.index];
  const esc = useTransform(p.pos, (v) => v / f.d);
  const alvo = mira !== null ? album.faixas[mira] : null;
  return (
    <div className="visor">
      <div className="visor-linha">
        <div className="visor-ctl">
          <button type="button" aria-label="Faixa anterior" onClick={() => p.ir(Math.max(0, p.index - 1))}><svg viewBox="0 0 24 24"><path d="M6 5v14M19 6 9 12l10 6Z" /></svg></button>
          <button type="button" className="play" aria-label={p.tocando ? "Pausar" : "Tocar"} onClick={pausar}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.svg key={p.tocando ? "pa" : "pl"} viewBox="0 0 24 24" initial={{ scale: 0.4, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0, rotate: 40 }} transition={mola}>
                {p.tocando ? <path d="M8 5v14M16 5v14" /> : <path d="M7 5 19 12 7 19Z" />}
              </motion.svg>
            </AnimatePresence>
          </button>
          <button type="button" aria-label="Próxima faixa" onClick={p.proxima}><svg viewBox="0 0 24 24"><path d="M18 5v14M5 6l10 6-10 6Z" /></svg></button>
        </div>
        <div className="visor-txt">
          <span className="visor-sup">{alvo ? `ir pra faixa ${dois(mira + 1)} · ${mmss(alvo.d)}` : `${p.tocando ? "no ar pelo Spotify" : "pausado"} · faixa ${dois(p.index + 1)} de ${album.faixas.length}`}</span>
          <AnimatePresence mode="wait" initial={false}>
            <motion.b key={alvo ? `m${mira}` : f.n} className={alvo ? "mirando" : undefined} initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -12, opacity: 0 }} transition={mola}>{alvo ? alvo.n : f.n}</motion.b>
          </AnimatePresence>
        </div>
        <span className="visor-t"><Relogio valor={comFaixas ? p.decorrido : p.pos} /> <i>de {mmss(comFaixas ? p.total : f.d)}</i></span>
      </div>
      {comFaixas ? (
        <div className="visor-faixas" onPointerLeave={() => setMira(null)}>
          {album.faixas.map((fx, i) => {
            const ao = p.index === i, ok = p.ouvidas.has(i);
            return (
              <button key={fx.n} type="button" className="vf" style={{ flexGrow: fx.d }} data-ao={ao || undefined} data-ok={ok || undefined} data-cl={album.tres[fx.n] ? true : undefined}
                onPointerEnter={() => setMira(i)} onFocus={() => setMira(i)} onBlur={() => setMira(null)} onClick={() => p.ir(i)} aria-label={`${dois(i + 1)} ${fx.n}`}>
                <i className="vf-trilho"><motion.i style={{ scaleX: ao ? esc : ok ? 1 : 0 }} /></i>
                {quebras.filter((q) => q.i === i).map((q, k) => <motion.svg key={k} className="vf-q" style={{ left: `${q.frac * 100}%` }} viewBox="0 0 8 20" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={mola}><path d="M4 1 L7 6 L1 11 L7 15 L4 19" /></motion.svg>)}
              </button>
            );
          })}
        </div>
      ) : <div className="visor-barra"><motion.i style={{ scaleX: esc }} /></div>}
      <button type="button" className="visor-embed" aria-expanded={embed} onClick={() => setEmbed((e) => !e)}>{embed ? "recolher o player do Spotify" : "trocar de faixa no player do Spotify"}</button>
      <AnimatePresence>
        {embed && <motion.div className="embed-ph" initial={{ height: 0, opacity: 0 }} animate={{ height: 152, opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={mola}><span>aqui abre o player oficial do Spotify, só quando pedido</span></motion.div>}
      </AnimatePresence>
    </div>
  );
}

/* ── os lados do disco: o vinil visto de cima ── */
function ladosDe(faixas) {
  const tot = total(faixas), A = [], B = []; let acc = 0;
  faixas.forEach((f, i) => { (acc + f.d / 2 <= tot / 2 ? A : B).push(i); acc += f.d; });
  return [A, B];
}
const R_FORA = 94, R_DENTRO = 38, FOLGA = 1.3;
function Lados({ album, p, quebras }) {
  const lados = useMemo(() => ladosDe(album.faixas), [album]);
  const [mira, setMira] = useState(null);
  const ladoAtual = lados.findIndex((l) => l.includes(p.index));
  const info = mira ?? p.index, fi = album.faixas[info];
  return (
    <section className="linha lados apaga">
      <h3 className="rotulo">Os lados do disco <span><Relogio valor={p.decorrido} /> de {mmss(p.total)}</span></h3>
      <div className="lados-grade">
        {lados.map((idx, l) => <LadoVinil key={l} letra={l ? "B" : "A"} idx={idx} album={album} p={p} quebras={quebras} atual={ladoAtual === l} onMira={setMira} />)}
      </div>
      <p className="lados-pe">
        <b>{dois(info + 1)} {fi.n}</b> · {mmss(fi.d)} · {p.index === info ? "a agulha está aqui" : p.ouvidas.has(info) ? "ouvida" : "ainda não"}
        {album.tres[fi.n] && <span className="lados-tres">uma das três</span>}
      </p>
    </section>
  );
}
function LadoVinil({ letra, idx, album, p, quebras, atual, onMira }) {
  const durs = idx.map((i) => album.faixas[i].d), tot = durs.reduce((s, d) => s + d, 0);
  const util = R_FORA - R_DENTRO - FOLGA * (idx.length - 1);
  let r = R_FORA;
  const bandas = idx.map((i, k) => { const w = (durs[k] / tot) * util, b = { i, de: r, ate: r - w, meio: r - w / 2, w }; r -= w + FOLGA; return b; });
  const bandasRef = useRef(bandas); bandasRef.current = bandas;
  // o braço: a agulha no raio de onde a faixa está; fora do lado, descansa fora do disco
  const raioDe = () => { const b = bandasRef.current.find((x) => x.i === p.index); return b ? b.de - (p.pos.get() / album.faixas[p.index].d) * b.w : R_FORA + 14; };
  const braco = useRef(null);
  const raio = useSpring(atual ? raioDe() : R_FORA + 14, { stiffness: 60, damping: 18 });
  useEffect(() => p.pos.on("change", () => { if (atual) raio.set(raioDe()); }), [p.pos, atual, p.index]); // eslint-disable-line
  useEffect(() => { raio.set(atual ? raioDe() : R_FORA + 14); }, [atual, p.index]); // eslint-disable-line
  useEffect(() => {
    // pivô fora do disco; a agulha cai na distância rr do centro
    const poe = (rr) => {
      const P = { x: 214, y: 6 }, C = { x: 100, y: 100 }, L = 150, dx = C.x - P.x, dy = C.y - P.y, d = Math.hypot(dx, dy);
      const cos = Math.max(-1, Math.min(1, (L * L + d * d - rr * rr) / (2 * L * d)));
      const ang = (Math.atan2(dy, dx) - Math.acos(cos)) * (180 / Math.PI);
      braco.current?.setAttribute("transform", `rotate(${ang.toFixed(2)} ${P.x} ${P.y})`);
    };
    poe(raio.get());
    return raio.on("change", poe);
  }, [raio]);
  return (
    <figure className="lado" data-atual={atual || undefined}>
      <svg viewBox="-4 -16 232 222" role="img" aria-label={`Lado ${letra}`}>
        <defs>
          <radialGradient id={`ls${letra}`}><stop offset="0.78" stopColor="#000" stopOpacity="0.32" /><stop offset="1" stopColor="#000" stopOpacity="0" /></radialGradient>
          <linearGradient id={`lb${letra}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0.28" stopColor="#fff" stopOpacity="0" /><stop offset="0.38" stopColor="#fff" stopOpacity="0.09" /><stop offset="0.46" stopColor="#fff" stopOpacity="0" /><stop offset="0.62" stopColor="#fff" stopOpacity="0" /><stop offset="0.7" stopColor="#fff" stopOpacity="0.05" /><stop offset="0.78" stopColor="#fff" stopOpacity="0" /></linearGradient>
        </defs>
        <ellipse cx="104" cy="107" rx="106" ry="104" fill={`url(#ls${letra})`} />
        <circle cx="100" cy="100" r={R_FORA + 3} className="l-borda" />
        {bandas.map((b) => {
          const ok = p.ouvidas.has(b.i), ao = p.index === b.i, f = album.faixas[b.i], C = 2 * Math.PI * b.meio;
          return (
            <g key={b.i} className="l-banda" data-ok={ok || undefined} data-ao={ao || undefined} data-cl={album.tres[f.n] ? true : undefined}
              onPointerEnter={() => onMira(b.i)} onPointerLeave={() => onMira(null)} onClick={() => p.ir(b.i)}>
              <circle cx="100" cy="100" r={b.meio} strokeWidth={b.w} className="l-fundo" />
              {ao && <Progresso p={p} d={f.d} r={b.meio} w={b.w} C={C} />}
              {quebras.filter((q) => q.i === b.i).map((q, k) => { const a = q.frac * Math.PI * 2 - Math.PI / 2; return <line key={k} className="l-quebra" x1={100 + Math.cos(a) * (b.de + 1)} y1={100 + Math.sin(a) * (b.de + 1)} x2={100 + Math.cos(a) * (b.ate - 1)} y2={100 + Math.sin(a) * (b.ate - 1)} />; })}
            </g>
          );
        })}
        <circle cx="100" cy="100" r={R_FORA} className="l-sulcos" />
        <circle cx="100" cy="100" r={R_FORA + 3} fill={`url(#lb${letra})`} pointerEvents="none" />
        {bandas.filter((b) => b.w > 5).map((b) => <text key={`n${b.i}`} x={100 + Math.cos(-2.3) * b.meio} y={100 + Math.sin(-2.3) * b.meio + 1.6} className="l-num" data-ok={p.ouvidas.has(b.i) || p.index === b.i || undefined}>{dois(b.i + 1)}</text>)}
        <circle cx="100" cy="100" r="31" className="l-rotulo" style={{ fill: album.pal[3] }} />
        <text x="100" y="97" className="l-lado">lado {letra}</text>
        <text x="100" y="108" className="l-dur">{mmss(tot)}</text>
        <circle cx="100" cy="100" r="2.4" className="l-furo" />
        <g ref={braco} className="l-braco" style={{ opacity: atual ? 1 : 0.3 }}>
          <path d="M214 6 L 352 6" className="l-haste" />
          <path d="M350 1.5 L 368 4 L 368 8 L 350 10.5 Z" className="l-cabeca" />
          <circle cx="364" cy="6" r="1.4" className="l-agulha" />
          <circle cx="214" cy="6" r="8" className="l-pivo" />
        </g>
      </svg>
      <figcaption>Lado {letra} · {idx.length} {idx.length === 1 ? "faixa" : "faixas"}</figcaption>
    </figure>
  );
}
function Progresso({ p, d, r, w, C }) {
  const dash = useTransform(p.pos, (v) => `${((v / d) * C).toFixed(2)} ${C.toFixed(2)}`);
  return <motion.circle cx="100" cy="100" r={r} strokeWidth={w} className="l-prog" style={{ strokeDasharray: dash }} transform="rotate(-90 100 100)" />;
}

/* ── o boletim clicável ── */
function Boletim({ album, p, todas, quebras }) {
  const { mola } = useAjuste();
  const [abertas, setAbertas] = useState(() => new Set());
  const alterna = (i) => setAbertas((a) => { const n = new Set(a); n.has(i) ? n.delete(i) : n.add(i); return n; });
  return (
    <ol className="boletim">
      {album.faixas.map((f, i) => {
        const ao = p.index === i, ok = p.ouvidas.has(i), aberta = ao || todas || abertas.has(i);
        return (
          <motion.li key={f.n} layout="position" transition={mola} className="fx" data-ao={ao || undefined} data-ok={ok || undefined} data-aberta={aberta || undefined}>
            <button type="button" className="fx-cab" aria-expanded={aberta} onClick={() => (ao ? null : alterna(i))}>
              <span className="fxN">{dois(i + 1)}</span>
              <span className="fxT"><b>{ao && <Marcador />}<span>{f.n}</span></b>{album.tres[f.n] && <em>não perde</em>}</span>
              <span className="fxD">{ao ? <span className="fxS">no ar</span> : ok ? <span className="fxS">✓</span> : null}{mmss(f.d)}</span>
            </button>
            <AnimatePresence initial={false}>
              {aberta && f.nota && (
                <motion.div className="fx-nota" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={mola}>
                  <p>{f.nota}</p>
                </motion.div>
              )}
            </AnimatePresence>
            {ao && <ProgressoFx p={p} d={f.d} />}
            {quebras.filter((q) => q.i === i).map((q, k) => (
              <motion.svg key={k} className="fx-q" style={{ left: `calc(32px + (100% - 32px) * ${q.frac})` }} viewBox="0 0 10 12" aria-label="aqui a escuta parou"
                initial={{ scaleY: 0, opacity: 0 }} animate={{ scaleY: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 420, damping: 16 }}>
                <path d="M5 0 L8.5 4 L1.5 8 L5 12" />
              </motion.svg>
            ))}
          </motion.li>
        );
      })}
    </ol>
  );
}
const Marcador = () => (
  <svg className="marcador" viewBox="0 0 200 20" preserveAspectRatio="none" aria-hidden="true">
    <motion.path d="M4 12 C 40 8, 80 14, 120 10 S 176 13, 196 9" stroke="#f3d31b" strokeWidth="15" strokeLinecap="round" fill="none" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.6, ease: [0.65, 0, 0.35, 1] }} />
  </svg>
);
function ProgressoFx({ p, d }) {
  const s = useTransform(p.pos, (v) => v / d);
  return <motion.i className="fx-prog" style={{ scaleX: s }} />;
}

/* ── placar ── */
function Conta({ v, className }) {
  const s = useSpring(v, { stiffness: 90, damping: 18 }), ref = useRef(null);
  useEffect(() => { s.set(v); }, [v, s]);
  useEffect(() => s.on("change", (x) => { if (ref.current) ref.current.textContent = Math.round(x); }), [s]);
  return <span ref={ref} className={className}>{v}</span>;
}
function Placar({ p, album, quebras, fechou, medida }) {
  const [min, setMin] = useState(0);
  useEffect(() => p.decorrido.on("change", (v) => setMin((m) => (m === Math.floor(v / 60) ? m : Math.floor(v / 60)))), [p.decorrido]);
  return (
    <div className="placar">
      <div className="ancora" data-medida={medida || undefined}><Roda semente={`placar:${album.key}`} ativo={fechou} folga={6} atraso={1.2} /><span className="g"><Conta v={p.ouvidas.size} /><span className="de">/{album.faixas.length}</span></span><small>faixas</small></div>
      <div><span className="g"><Conta v={min} /><span className="de">′</span></span><small>minutos</small></div>
      <div><span className="g"><Conta v={quebras} /></span><small>quebras</small></div>
    </div>
  );
}

/* ── dezembro em capas; no verso, a classificação dos discos do mês ── */
function CartaoMes({ medida }) {
  const { mola } = useAjuste();
  const [virado, setVirado] = useState(false);
  const dez = ESTANTE.filter((e) => /^\d\d\/12$/.test(e.dia));
  const porDia = new Map(dez.map((e) => [Number(e.dia.slice(0, 2)), e]));
  const media = dez.reduce((s, e) => s + e.nota, 0) / dez.length;
  const tabela = [...dez].sort((a, b) => b.nota - a.nota || Number(TACADAS.has(b.key)) - Number(TACADAS.has(a.key)) || a.dia.localeCompare(b.dia));
  const generos = dez.reduce((m, e) => ({ ...m, [e.genero]: (m[e.genero] ?? 0) + 1 }), {});
  const [gTop, gN] = Object.entries(generos).sort((a, b) => b[1] - a[1])[0];
  const MOSTRA = 7;
  return (
    <div className="cartao-palco">
      <h2 className="cal-topo">Dezembro em capas</h2>
      <motion.div className="cartao" animate={{ rotateY: virado ? 180 : 0 }} transition={{ ...mola, stiffness: mola.stiffness * 0.7 }}>
        <div className="cartao-face">
          <div className="cal">
            {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i} className="sem">{d}</span>)}
            {Array.from({ length: 2 }, (_, i) => <span key={`b${i}`} />)}
            {Array.from({ length: 31 }, (_, i) => {
              const d = i + 1, e = porDia.get(d), hoje = d === 15;
              if (hoje) return <div key={d} className="dia hoje ancora" data-medida={medida || undefined} style={{ backgroundImage: `url(${capa(ATIVOS[0])})` }}><span className="dn">{d}</span><Roda semente="cal:15" folga={5} espessura={2.4} cor="#161513" atraso={0.9} /></div>;
              if (!e) return <div key={d} className="dia" data-futuro={d > 15 || undefined}><span className="dn">{d}</span></div>;
              return <motion.div key={d} className="dia c" style={{ backgroundImage: `url(${capa(e)})` }} whileHover={{ y: -3, scale: 1.06, zIndex: 3 }} transition={mola} title={`${d}: ${e.titulo}`}><span className="dn">{d}</span>{TACADAS.has(e.key) && <i className="dia-t" />}</motion.div>;
            })}
          </div>
        </div>
        <div className="cartao-face tras" style={{ backgroundImage: grao(0.9, 0.2) }}>
          <div className="bol-topo"><b>A tabela do mês</b><span>até o dia 15</span></div>
          <div className="bol-nums">
            <div><b>{dez.length}</b><span>discos fechados</span></div>
            <div><b>{media.toFixed(1).replace(".", ",")}</b><span>tua nota média</span></div>
            <div><b>{dez.filter((e) => TACADAS.has(e.key)).length}</b><span>de uma tacada</span></div>
          </div>
          <table className="classif">
            <thead><tr><th>#</th><th>disco</th><th>nota</th><th>min</th></tr></thead>
            <tbody>{tabela.slice(0, MOSTRA).map((e, i) => (
              <tr key={e.key}>
                <td>{i + 1}º</td>
                <td><span className="cl-t">{e.titulo}</span>{TACADAS.has(e.key) && <i className="cl-tac" title="de uma tacada">tacada</i>}</td>
                <td className="cl-est">{"★".repeat(e.nota)}<i>{"★".repeat(5 - e.nota)}</i></td>
                <td>{e.min}</td>
              </tr>
            ))}</tbody>
          </table>
          <p className="bol-pe">e mais {tabela.length - MOSTRA} · gênero do mês: <b>{GENERO[gTop]}</b>, {gN} discos</p>
        </div>
      </motion.div>
      <button type="button" className="fb" onClick={() => setVirado((v) => !v)}>{virado ? "ver as capas" : "virar cartão"}</button>
    </div>
  );
}

/* ── a porta da sala ── */
function PortaSala({ de, album, onVolta }) {
  const cx = de.left + de.width / 2, cy = de.top + de.height / 2;
  return (
    <motion.div className="porta" initial={{ clipPath: `circle(0px at ${cx}px ${cy}px)` }} animate={{ clipPath: `circle(150vmax at ${cx}px ${cy}px)` }} exit={{ clipPath: `circle(0px at ${cx}px ${cy}px)` }}
      transition={{ type: "spring", stiffness: 60, damping: 18 }}>
      <motion.img src={capa(album)} alt="" initial={{ scale: 0.6, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 90, damping: 16, delay: 0.25 }} />
      <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.45 }}>
        <p>A Sala de Escuta</p>
        <h2>{album.titulo}</h2>
        <div className="porta-acoes"><a href={SALA_URL} target="_blank" rel="noreferrer">abrir o protótipo da Sala</a><button type="button" onClick={onVolta}>voltar pro jornal</button></div>
      </motion.div>
    </motion.div>
  );
}

createRoot(document.getElementById("app")).render(<StrictMode><App /></StrictMode>);
