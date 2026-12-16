import { StrictMode, useEffect, useMemo, useRef, useState, useCallback } from "react";
import { createRoot } from "react-dom/client";
import { motion, AnimatePresence, MotionConfig, LayoutGroup, useMotionValue, useSpring, useTransform, useMotionTemplate, useAnimationFrame, useAnimationControls } from "framer-motion";
import { ATIVOS, ESTANTE, GENERO, NOTAS, mmss, dois, total, hsl } from "../shared/data.js";
import { capa, difusa, grao, madeira, lombadaCor } from "../shared/capas.js";
import { CAA } from "../shared/caa.js";
import { AjusteProvider, PADRAO, Painel, Filtros, Vinil, Manga, Verso, Carimbo, usePlayer, useAjuste, Relogio, Tinta } from "../shared/kit.jsx";

const VISTAS = [
  ["sala-a", "Sala · A", "Mesa de audição"],
  ["sala-b", "Sala · B", "Câmara escura"],
  ["sala-c", "Sala · C", "Encarte aberto"],
  ["sala-d", "Sala · D", "Câmara com encarte"],
  ["estante", "Estante", "Tua estante"],
];
const vistaDoHash = () => { const h = location.hash.slice(1); return VISTAS.some(([k]) => k === h) ? h : "sala-a"; };

/** Um disco da estante sem matéria no protótipo ganha faixas genéricas, só pra tocar. */
function comoAtivo(e) {
  const a = ATIVOS.find((x) => x.key === e.key);
  if (a) return a;
  const n = Math.max(6, Math.round(e.min / 4.4)), d = Math.round((e.min * 60) / n);
  return { ...e, gravadora: "", estudio: "", produtor: "", engenheiro: "", tres: {}, curiosidades: [], fina: "", abre: "", secoes: [], manchete: [e.titulo, "", ""],
    faixas: Array.from({ length: n }, (_, i) => ({ n: `Faixa ${dois(i + 1)}`, d: d + ((i * 37) % 60) - 30, nota: "" })) };
}

function App() {
  const [ajuste, setAjuste] = useState(PADRAO);
  const [vista, setVista] = useState(vistaDoHash);
  const [album, setAlbum] = useState(ATIVOS[0]);
  const [contempla, setContempla] = useState(false);
  const [festa, setFesta] = useState(0);
  useEffect(() => { const f = () => setVista(vistaDoHash()); addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  const ir = (k) => { location.hash = k; };
  const reouvir = (e) => { setAlbum(comoAtivo(e)); ir(vista === "estante" ? "sala-a" : vista); };
  const naSala = vista.startsWith("sala");
  return (
    <MotionConfig reducedMotion="user">
      <AjusteProvider valor={ajuste}>
        <Filtros />
        <nav className="topo" data-escondido={(contempla && naSala) || undefined} aria-label="Vistas">
          <b>Arcadium</b>
          <div className="topo-abas">
            {VISTAS.map(([k, r, d]) => (
              <a key={k} href={`#${k}`} aria-current={vista === k || undefined} title={d}>
                {vista === k && <motion.i layoutId="topo-marca" className="topo-marca" transition={{ type: "spring", stiffness: 380, damping: 32 }} />}
                <span>{r}</span><small>{d}</small>
              </a>
            ))}
          </div>
        </nav>
        <AnimatePresence mode="wait">
          <motion.div key={vista === "estante" ? "estante" : `sala-${album.key}-${vista}`} className="vista" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
            {vista === "estante" ? <Estante onReouvir={reouvir} /> : <Sala variante={vista.slice(-1)} album={album} contempla={contempla} festa={festa} />}
          </motion.div>
        </AnimatePresence>
        <Painel ajuste={ajuste} setAjuste={setAjuste} acoes={[
          { rotulo: "Disparar disco fechado", fazer: () => { if (!naSala) ir("sala-a"); setFesta((n) => n + 1); } },
          { rotulo: "Alternar álbum ativo", fazer: () => setAlbum((a) => ATIVOS[(ATIVOS.findIndex((x) => x.key === a.key) + 1) % ATIVOS.length]) },
          { rotulo: "Modo contemplação", fazer: () => setContempla((c) => !c), ligado: contempla },
          { rotulo: naSala ? "Ir pra estante" : "Voltar pra sala", fazer: () => ir(naSala ? "estante" : "sala-a") },
        ]} />
      </AjusteProvider>
    </MotionConfig>
  );
}

/* ════════════════════ a sala ════════════════════ */
function useSala(album, festa) {
  const aj = useAjuste();
  const [fechou, setFechou] = useState(false);
  const inicio = album.key === "dark-side" ? 3 : 0;
  const p = usePlayer(album.faixas, { inicio, pos0: album.key === "dark-side" ? 18 : 6, tempo: aj.tempo, onFim: () => setFechou(true) });
  const f0 = useRef(festa);
  useEffect(() => { if (festa !== f0.current) { f0.current = festa; p.fechar(); } }, [festa]); // eslint-disable-line
  const [notas, setNotas] = useState([]);
  const anotar = (texto) => setNotas((n) => [...n, { i: p.index, t: p.pos.get(), abs: p.decorrido.get(), texto }]);
  return { p, fechou, notas, anotar, f: album.faixas[p.index] };
}

function Sala({ variante, album, contempla, festa }) {
  const s = useSala(album, festa);
  if (variante === "b") return <SalaB album={album} s={s} contempla={contempla} />;
  if (variante === "c") return <SalaC album={album} s={s} contempla={contempla} />;
  if (variante === "d") return <SalaD album={album} s={s} contempla={contempla} />;
  return <SalaA album={album} s={s} contempla={contempla} />;
}

/* ── A · mesa de audição ── */
function SalaA({ album, s, contempla }) {
  const { p, f, fechou } = s;
  const { luz, grao: g, mola } = useAjuste();
  const [virada, setVirada] = useState(false);
  const lx = useMotionValue(0.35), ly = useMotionValue(0.2);
  const slx = useSpring(lx, { stiffness: 30, damping: 20 }), sly = useSpring(ly, { stiffness: 30, damping: 20 });
  const px = useTransform(slx, (v) => `${v * 100}%`), py = useTransform(sly, (v) => `${v * 100}%`);
  const lampada = useMotionTemplate`radial-gradient(55% 60% at ${px} ${py}, rgba(255,214,150,${0.26 * luz}), rgba(255,190,120,${0.08 * luz}) 45%, transparent 75%)`;
  return (
    <div className="sala sala-a" data-contempla={contempla || undefined} onPointerMove={(e) => { lx.set(0.2 + (e.clientX / innerWidth) * 0.4); ly.set(0.1 + (e.clientY / innerHeight) * 0.3); }}>
      <div className="mesa" style={{ backgroundImage: `${madeira(0.5 + g * 0.2)}, linear-gradient(180deg,#2b1b10,#1c120b)` }} />
      <motion.div className="lampada" style={{ background: lampada }} />
      <div className="sala-a-grade">
        <div className="palco-a">
          <motion.div className="vinil-a" animate={{ x: virada ? "6%" : p.tocando ? "38%" : "22%", rotate: p.tocando ? 0 : -4 }} transition={{ ...mola, stiffness: mola.stiffness * 0.45 }}>
            <Vinil tam="100%" tocando={p.tocando} rotulo={album.pal[3]} titulo={album.titulo} />
          </motion.div>
          <div className="manga-a"><Manga album={album} virada={virada} verso={<Verso album={album} />} tam="100%" vivo={p.tocando} /></div>
          <div className="palco-a-pe">
            <button type="button" className="fio-claro" onClick={() => setVirada((v) => !v)}>{virada ? "ver a capa" : "virar capa"}</button>
            <span className="sala-status" data-ao={p.tocando || undefined}><i />{p.tocando ? "o Spotify diz que está tocando" : fechou ? "disco fechado" : "pausado"}</span>
          </div>
        </div>
        <Encarte album={album} s={s} classe="encarte-a" />
      </div>
      <div className="sala-a-base">
        <Linha album={album} s={s} />
        <Caderno album={album} s={s} />
      </div>
    </div>
  );
}

/* ── B · câmara escura ── */
function SalaB({ album, s, contempla }) {
  const { p, f, fechou } = s;
  const { luz, mola } = useAjuste();
  // um "volume" que respira: não é análise de áudio, é só a sala viva
  const resp = useMotionValue(0);
  useAnimationFrame((t) => { if (p.tocando) resp.set((Math.sin(t / 900) * 0.5 + Math.sin(t / 370) * 0.3 + Math.sin(t / 1700) * 0.2) * 0.5 + 0.5); });
  const escala = useSpring(useTransform(resp, [0, 1], [1.12, 1.2]), { stiffness: 40, damping: 18 });
  const opac = useTransform(resp, [0, 1], [0.5 * luz, 0.78 * luz]);
  const [caderno, setCaderno] = useState(false);
  return (
    <div className="sala sala-b" data-contempla={contempla || undefined}>
      <motion.div className="ambiente" style={{ backgroundImage: `url(${difusa(album)})`, scale: escala, opacity: opac }} />
      <div className="ambiente-veu" />
      <div className="sala-b-centro">
        <div className="palco-b">
          <motion.div className="vinil-b2" animate={{ y: p.tocando ? "-24%" : "-6%", x: p.tocando ? "18%" : "4%" }} transition={{ ...mola, stiffness: mola.stiffness * 0.4 }}>
            <Vinil tam="100%" tocando={p.tocando} rotulo={album.pal[3]} titulo={album.titulo} />
          </motion.div>
          <div className="manga-b2"><Manga album={album} virada={false} verso={null} tam="100%" vivo={p.tocando} /></div>
        </div>
        <div className="legenda">
          <AnimatePresence mode="wait">
            <motion.div key={p.index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }}>
              <p className="legenda-faixa"><span>{dois(p.index + 1)}</span>{f.n}{album.tres[f.n] && <em>uma das três</em>}</p>
              {f.nota && <p className="legenda-nota"><Tinta texto={f.nota} atraso={0.3} passo={0.05} /></p>}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      <div className="sala-b-base esconde">
        <LinhaFina album={album} s={s} />
        <div className="sala-b-pe">
          <span><Relogio valor={p.pos} /> de {mmss(f.d)}</span>
          <button type="button" onClick={p.alternar} className="fio-claro">{p.tocando ? "pausar" : "tocar"}</button>
          <button type="button" onClick={() => setCaderno((c) => !c)} className="fio-claro" aria-expanded={caderno}>{caderno ? "fechar o caderno" : "abrir o caderno"}</button>
        </div>
      </div>
      <AnimatePresence>
        {(caderno || fechou) && (
          <motion.div className="caderno-b" initial={{ y: 60, opacity: 0, rotate: 2 }} animate={{ y: 0, opacity: 1, rotate: -1 }} exit={{ y: 60, opacity: 0 }} transition={mola}>
            <Caderno album={album} s={s} compacto />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ── C · encarte aberto ── */
function SalaC({ album, s, contempla }) {
  const { p, f } = s;
  const { mola, parallax } = useAjuste();
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 16 }), sy = useSpring(my, { stiffness: 60, damping: 16 });
  const rx = useTransform(sy, [-0.5, 0.5], [22 + 5 * parallax, 22 - 5 * parallax]), rz = useTransform(sx, [-0.5, 0.5], [-1.5 * parallax, 1.5 * parallax]);
  const ry = useTransform(sx, [-0.5, 0.5], [-6 * parallax, 6 * parallax]);
  return (
    <div className="sala sala-c" data-contempla={contempla || undefined} onPointerMove={(e) => { mx.set(e.clientX / innerWidth - 0.5); my.set(e.clientY / innerHeight - 0.5); }}>
      <div className="feltro" style={{ backgroundImage: grao(0.6, 0.5, 9) }} />
      <div className="sala-c-palco">
        <motion.div className="gatefold" style={{ rotateX: rx, rotateZ: rz, rotateY: ry }}>
          <div className="gf-esq">
            <img src={capa(album)} alt={`Capa de ${album.titulo}`} />
            <div className="gf-dobra" />
          </div>
          <motion.div className="gf-dir" initial={{ rotateY: -178 }} animate={{ rotateY: 0 }} transition={{ ...mola, stiffness: mola.stiffness * 0.35, damping: mola.damping * 0.9, delay: 0.2 }} style={{ backgroundImage: grao(0.9, 0.28) }}>
            <PapelEncarte album={album} p={p} f={f} />
          </motion.div>
        </motion.div>
        <motion.div className="vinil-c" initial={{ x: "-30%", opacity: 0 }} animate={{ x: p.tocando ? "0%" : "-20%", opacity: 1 }} transition={{ ...mola, stiffness: mola.stiffness * 0.4 }}>
          <Vinil tam="100%" tocando={p.tocando} rotulo={album.pal[3]} titulo={album.titulo} />
        </motion.div>
      </div>
      <div className="sala-c-base esconde">
        <Linha album={album} s={s} claro />
        <Caderno album={album} s={s} />
      </div>
    </div>
  );
}
/** O lado de dentro do encarte: as faixas, a nota da que toca e a ficha. */
function PapelEncarte({ album, p, f }) {
  const meio = Math.ceil(album.faixas.length / 2);
  return (
      <div className="gf-papel">
        <div className="gf-cab"><b>{album.titulo}</b><span>{album.artista} · {album.ano}</span></div>
        <div className="gf-cols">
          {[album.faixas.slice(0, meio), album.faixas.slice(meio)].map((lado, l) => (
            <div key={l}>
              <h4>Lado {l ? "B" : "A"}</h4>
              {lado.map((fx, k) => { const i = l ? meio + k : k, ao = i === p.index, ok = p.ouvidas.has(i); return (
                <button type="button" key={fx.n} className="gf-fx" data-ao={ao || undefined} data-ok={ok || undefined} onClick={() => p.ir(i)}>
                  <span className="gf-n">{dois(i + 1)}</span>
                  <span className="gf-nome">{fx.n}{ao && <Sublinha />}</span>
                  <span className="gf-d">{mmss(fx.d)}</span>
                </button>); })}
            </div>
          ))}
        </div>
        <div className="gf-nota">
          <AnimatePresence mode="wait">
            <motion.div key={p.index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <h5>{f.n}</h5>
              <p style={{ filter: "url(#tinta-papel)" }}>{f.nota ? <Tinta texto={f.nota} passo={0.04} /> : "—"}</p>
              {album.tres[f.n] && <p className="gf-tres">Uma das três que fizeram o disco, {album.tres[f.n]}.</p>}
            </motion.div>
          </AnimatePresence>
        </div>
        <dl className="gf-ficha">
          {album.gravadora && <div><dt>Gravadora</dt><dd>{album.gravadora}</dd></div>}
          {album.estudio && <div><dt>Gravado em</dt><dd>{album.estudio}</dd></div>}
          {album.engenheiro && <div><dt>Engenharia</dt><dd>{album.engenheiro}</dd></div>}
        </dl>
      </div>
  );
}

/* ── D · a câmara escura da B, com o encarte da C abrindo da capa ── */
function SalaD({ album, s, contempla }) {
  const { p, f, fechou } = s;
  const { luz, mola, parallax } = useAjuste();
  const real = CAA[album.key];
  // com a parte de dentro da capa dupla, abre como o disco de verdade; sem ela, o encarte do Arcadium sai da capa
  const dupla = Boolean(real?.dentro);
  const resp = useMotionValue(0);
  useAnimationFrame((t) => { if (p.tocando) resp.set((Math.sin(t / 900) * 0.5 + Math.sin(t / 370) * 0.3 + Math.sin(t / 1700) * 0.2) * 0.5 + 0.5); });
  const escala = useSpring(useTransform(resp, [0, 1], [1.12, 1.2]), { stiffness: 40, damping: 18 });
  const opac = useTransform(resp, [0, 1], [0.5 * luz, 0.78 * luz]);
  const [caderno, setCaderno] = useState(false);
  const [aberto, setAberto] = useState(false);
  const [virada, setVirada] = useState(false);
  const palco = useRef(null);
  const [cabe, setCabe] = useState(1);
  useEffect(() => {
    const mede = () => { const w = palco.current?.offsetWidth || 1; setCabe(Math.min(1, (innerWidth * 0.94) / (w * 2))); };
    mede(); addEventListener("resize", mede); return () => removeEventListener("resize", mede);
  }, []);
  useEffect(() => { const k = (e) => { if (e.key === "Escape") setAberto(false); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, []);
  const abrir = () => { setVirada(false); setAberto(true); };
  // aberto, o álbum deita um pouco e segue a mão; fechado, quem inclina é a capa
  const abre = useSpring(0, { stiffness: 60, damping: 16 });
  useEffect(() => { abre.set(aberto ? 1 : 0); }, [aberto, abre]);
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 16 }), sy = useSpring(my, { stiffness: 60, damping: 16 });
  const rx = useTransform([sy, abre], ([y, a]) => (9 - y * 10 * parallax) * a);
  const ry = useTransform([sx, abre], ([x, a]) => x * 10 * parallax * a);
  // a capa dupla: a frente gira pela lombada da esquerda e mostra o lado de dentro
  const giro = useSpring(0, { ...mola, stiffness: mola.stiffness * 0.3, damping: mola.damping * 0.95 });
  useEffect(() => { giro.set(aberto && dupla ? -180 : 0); }, [aberto, dupla, giro]);
  const frenteVis = useTransform(giro, (v) => (v > -90 ? 1 : 0));
  const dentroVis = useTransform(giro, (v) => (v <= -90 ? 1 : 0));
  const sombraGiro = useTransform(giro, [0, -90, -180], [0, 0.55, 0]);
  const baseVis = useTransform(giro, [0, -4], [0, 1]);
  const lado = p.index < Math.ceil(album.faixas.length / 2) ? 0 : 1;
  const selo = real?.selos?.[lado];
  return (
    <div className="sala sala-b sala-d" data-contempla={contempla || undefined} data-aberto={aberto || undefined} data-dupla={dupla || undefined}
      onPointerMove={(e) => { mx.set(e.clientX / innerWidth - 0.5); my.set(e.clientY / innerHeight - 0.5); }}>
      <motion.div className="ambiente" style={{ backgroundImage: `url(${real ? real.frente : difusa(album)})`, scale: escala, opacity: opac }} data-real={real ? true : undefined} />
      <div className="ambiente-veu" />
      <div className="sala-b-centro">
        <motion.div className="livro-palco" animate={{ scale: aberto ? cabe : 1, y: aberto ? "4vh" : 0 }} transition={{ ...mola, stiffness: mola.stiffness * 0.45 }}>
          <motion.div ref={palco} className="palco-b livro" style={{ rotateX: rx, rotateY: ry }} animate={{ x: aberto ? (dupla ? "50%" : "-50%") : "0%" }} transition={{ ...mola, stiffness: mola.stiffness * 0.45, damping: mola.damping * 0.95 }}>
            <motion.i className="livro-sombra" style={{ opacity: abre }} />
            <motion.div className="vinil-b2" animate={{ y: p.tocando ? (aberto ? "2%" : "-4%") : "-2%", x: p.tocando ? (aberto ? (dupla ? "64%" : "128%") : "62%") : "4%" }} transition={{ ...mola, stiffness: mola.stiffness * 0.4 }}>
              <Vinil tam="100%" tocando={p.tocando} rotulo={album.pal[3]} titulo={album.titulo} selo={selo} />
            </motion.div>
            {dupla && (
              <motion.div className="gf-base" style={{ opacity: baseVis, backgroundImage: `url(${real.dentro})` }}>
                <i className="gf-base-lombada" />
                <motion.i className="gf-base-luz" style={{ opacity: sombraGiro }} />
              </motion.div>
            )}
            <motion.div className="gf-capa" style={{ rotateY: giro }}>
              <motion.div className="gf-capa-frente manga-b2" style={{ opacity: frenteVis }} onClick={() => !aberto && abrir()} role="button" tabIndex={0} aria-label="Abrir o encarte"
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); aberto ? setAberto(false) : abrir(); } }}>
                <Manga album={album} img={real?.frente} virada={virada} verso={real?.verso ? <img className="verso-real" src={real.verso} alt={`Verso de ${album.titulo}`} /> : <Verso album={album} />} tam="100%" vivo={p.tocando} inclina={!aberto} />
                {!dupla && <motion.i className="livro-dobra" style={{ opacity: abre }} />}
              </motion.div>
              {dupla && <motion.div className="gf-capa-dentro" style={{ opacity: dentroVis, backgroundImage: `url(${real.dentro})` }}><i /></motion.div>}
            </motion.div>
            {!dupla && (
              <motion.div className="gf-dir livro-dir" initial={false} animate={{ rotateY: aberto ? 0 : -179 }}
                transition={aberto ? { ...mola, stiffness: mola.stiffness * 0.35, damping: mola.damping * 0.9, delay: 0.12 } : { ...mola, stiffness: mola.stiffness * 0.5 }}
                style={{ backgroundImage: grao(0.9, 0.28) }} aria-hidden={!aberto}>
                <PapelEncarte album={album} p={p} f={f} />
              </motion.div>
            )}
          </motion.div>
        </motion.div>
        <motion.div className="legenda" animate={{ opacity: aberto ? 0 : 1, y: aberto ? 16 : 0 }} transition={mola} aria-hidden={aberto}>
          <AnimatePresence mode="wait">
            <motion.div key={p.index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }}>
              <p className="legenda-faixa"><span>{dois(p.index + 1)}</span>{f.n}{album.tres[f.n] && <em>uma das três</em>}</p>
              {f.nota && <p className="legenda-nota"><Tinta texto={f.nota} atraso={0.3} passo={0.05} /></p>}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
      <div className="sala-b-base esconde">
        <LinhaFina album={album} s={s} />
        <div className="sala-b-pe">
          <span><Relogio valor={p.pos} /> de {mmss(f.d)}</span>
          <button type="button" onClick={p.alternar} className="fio-claro">{p.tocando ? "pausar" : "tocar"}</button>
          <button type="button" onClick={() => (aberto ? setAberto(false) : abrir())} className="fio-claro" aria-expanded={aberto}>{aberto ? "fechar o encarte" : "abrir o encarte"}</button>
          {!aberto && <button type="button" onClick={() => setVirada((v) => !v)} className="fio-claro">{virada ? "ver a frente" : "virar a capa"}</button>}
          <button type="button" onClick={() => setCaderno((c) => !c)} className="fio-claro" aria-expanded={caderno}>{caderno ? "fechar o caderno" : "abrir o caderno"}</button>
          <span className="fonte">{!real ? "sem imagens do disco: capa desenhada" : real.fonte === "classico" ? "o vinil original não está no Cover Art Archive: a capa é a que o Clássico já usa" : <>imagens do Cover Art Archive · {real.edicao}</>}</span>
        </div>
      </div>
      <AnimatePresence>
        {(caderno || fechou) && (
          <motion.div className="caderno-b" initial={{ y: 60, opacity: 0, rotate: 2 }} animate={{ y: 0, opacity: 1, rotate: -1 }} exit={{ y: 60, opacity: 0 }} transition={mola}>
            <Caderno album={album} s={s} compacto />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const Sublinha = () => (
  <svg className="sublinha" viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
    <motion.path d="M2 7 C 50 3, 110 10, 198 5" stroke="#c8371e" strokeWidth="3" strokeLinecap="round" fill="none" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.8, ease: [0.65, 0, 0.35, 1] }} />
  </svg>
);

/* ── o encarte ao vivo (A) ── */
function Encarte({ album, s, classe }) {
  const { p, f } = s;
  const { mola } = useAjuste();
  const cur = album.curiosidades.find(([n]) => n === f.n);
  return (
    <section className={`encarte ${classe}`} style={{ backgroundImage: grao(0.9, 0.3) }} aria-live="polite">
      <div className="encarte-topo"><span>Encarte ao vivo</span><span>{album.titulo}</span></div>
      <AnimatePresence mode="wait">
        <motion.div key={`${album.key}${p.index}`} className="encarte-corpo" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={mola}>
          <div className="encarte-num">{dois(p.index + 1)}</div>
          <h2>{f.n}</h2>
          <p className="encarte-t"><Relogio valor={p.pos} /> de {mmss(f.d)}</p>
          <p className="encarte-nota">{f.nota ? <Tinta texto={f.nota} atraso={0.15} passo={0.035} /> : <span className="encarte-vazio">Este disco entra com a matéria do app.</span>}</p>
          {album.tres[f.n] && (
            <motion.aside className="encarte-tres" initial={{ x: 30, opacity: 0, rotate: 2 }} animate={{ x: 0, opacity: 1, rotate: -1.2 }} transition={{ ...mola, delay: 0.6 }}>
              <b>Uma das três que fizeram o disco</b>
              <span>{album.tres[f.n]}.</span>
            </motion.aside>
          )}
          {cur && (
            <motion.aside className="encarte-roda" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...mola, delay: 1 }}>
              <b>Pra contar na roda</b><span>{cur[1]}</span>
            </motion.aside>
          )}
        </motion.div>
      </AnimatePresence>
    </section>
  );
}

/* ── a linha do disco, com marcadores ── */
function Linha({ album, s, claro }) {
  const { p, notas } = s;
  const tot = p.total;
  const cabeca = useTransform(p.decorrido, (v) => `${(v / tot) * 100}%`);
  return (
    <div className={`linha-disco ${claro ? "claro" : ""}`}>
      <div className="linha-rot"><span>A linha do disco</span><span><Relogio valor={p.decorrido} /> de {mmss(tot)}</span></div>
      <div className="linha-trilho">
        {album.faixas.map((fx, i) => (
          <button key={fx.n} type="button" className="linha-seg" style={{ flexGrow: fx.d }} data-ok={p.ouvidas.has(i) || undefined} data-ao={p.index === i || undefined} onClick={() => p.ir(i)} title={`${dois(i + 1)} ${fx.n}`}>
            {album.tres[fx.n] && <svg className="estrela" viewBox="0 0 20 20" aria-label="uma das três"><path d="M10 1.8l2.5 5.4 5.8.6-4.4 3.9 1.3 5.7L10 14.5l-5.2 2.9 1.3-5.7-4.4-3.9 5.8-.6z" /></svg>}
            <span>{dois(i + 1)}</span>
          </button>
        ))}
        {notas.map((n, k) => <motion.i key={k} className="linha-nota" style={{ left: `${(n.abs / tot) * 100}%` }} initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} title={n.texto} />)}
        <motion.i className="linha-cabeca" style={{ left: cabeca }} />
      </div>
    </div>
  );
}
function LinhaFina({ album, s }) {
  const { p } = s;
  const cabeca = useTransform(p.decorrido, (v) => v / p.total);
  let acc = 0;
  return (
    <div className="linha-fina">
      <motion.i className="lf-enche" style={{ scaleX: cabeca }} />
      {album.faixas.map((fx, i) => { const x = (acc / p.total) * 100; acc += fx.d; return <button key={fx.n} type="button" style={{ left: `${x}%` }} className="lf-marca" data-tres={album.tres[fx.n] ? true : undefined} onClick={() => p.ir(i)} aria-label={`${dois(i + 1)} ${fx.n}`} />; })}
    </div>
  );
}

/* ── o caderno de anotações ── */
function Caderno({ album, s, compacto }) {
  const { p, fechou, notas, anotar, f } = s;
  const { mola } = useAjuste();
  const [nota, setNota] = useState(0), [mira, setMira] = useState(0);
  const [texto, setTexto] = useState("");
  const [solta, setSolta] = useState("");
  const ver = mira || nota;
  return (
    <section className={`caderno ${compacto ? "compacto" : ""}`} style={{ backgroundImage: grao(0.9, 0.22) }} aria-label="Caderno de anotações">
      <div className="caderno-cab">
        <b>Crítica do leitor</b>
        <div className="estrelas" onPointerLeave={() => setMira(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <motion.button key={n} type="button" data-on={n <= ver || undefined} aria-label={`${n} estrelas`} aria-pressed={nota === n}
              onPointerEnter={() => setMira(n)} onClick={() => setNota(n)} whileHover={{ y: -3, rotate: -10 }} whileTap={{ scale: 0.8 }} transition={mola}>★</motion.button>
          ))}
          <span>{ver ? NOTAS[ver - 1] : "quantas estrelas?"}</span>
        </div>
      </div>
      {notas.length > 0 && (
        <ul className="soltas">
          <AnimatePresence initial={false}>
            {notas.map((n, k) => (
              <motion.li key={k} layout initial={{ opacity: 0, y: -8, rotate: -2 }} animate={{ opacity: 1, y: 0, rotate: (k % 3) - 1 }} transition={mola}>
                <i>{album.faixas[n.i].n} · {mmss(n.t)}</i>{n.texto}
              </motion.li>
            ))}
          </AnimatePresence>
        </ul>
      )}
      <form className="solta-form" onSubmit={(e) => { e.preventDefault(); if (solta.trim()) { anotar(solta.trim()); setSolta(""); } }}>
        <input id="anotacao-solta" value={solta} onChange={(e) => setSolta(e.target.value)} placeholder={`anota algo em ${f.n} (${mmss(p.pos.get())})…`} aria-label="Anotação presa a este momento" />
        <button type="submit" className="fio-tinta">prender</button>
      </form>
      {!compacto && <textarea id="critica" className="pautado" rows={3} value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="o que ficou do disco" aria-label="Tua crítica" />}
      <AnimatePresence>
        {fechou && (
          <motion.div className="caderno-fechou" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Carimbo texto="fechado" sub="salvo na edição de 15 · dez" giro={-6} tam={compacto ? 0.7 : 0.85} />
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}

/* ════════════════════ a estante ════════════════════ */
const MODOS = [["ano", "Por ano"], ["cor", "Por cor"], ["nota", "Por nota"], ["colecao", "Por coleção"]];
const alturaDe = (k) => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return 196 + (h % 40); };
const largDe = (min) => Math.round(22 + min * 0.5);

function ordena(lista, modo) {
  const l = [...lista];
  if (modo === "ano") l.sort((a, b) => a.ano - b.ano || a.titulo.localeCompare(b.titulo));
  if (modo === "cor") l.sort((a, b) => { const k = (e) => { const [h, s, lu] = hsl(e.pal[0]); return s < 0.2 ? 1000 + (1 - lu) * 100 : h; }; return k(a) - k(b); });
  if (modo === "nota") l.sort((a, b) => (b.nota || -1) - (a.nota || -1) || a.titulo.localeCompare(b.titulo));
  if (modo === "colecao") l.sort((a, b) => a.colecao.localeCompare(b.colecao) || a.ano - b.ano);
  // divisórias entre grupos
  const grupo = (e) => modo === "ano" ? `anos ${String(e.ano).slice(2, 3)}0` : modo === "nota" ? (e.nota ? "★".repeat(e.nota) : "na fila") : modo === "colecao" ? e.colecao : null;
  const out = []; let ant = null;
  for (const e of l) { const g = grupo(e); if (g && g !== ant) { out.push({ divisoria: g, key: `div-${g}` }); ant = g; } out.push(e); }
  return out;
}

function Estante({ onReouvir }) {
  const { mola, grao: g } = useAjuste();
  const [modo, setModo] = useState("ano");
  const [aberto, setAberto] = useState(null);
  const itens = useMemo(() => ordena(ESTANTE, modo), [modo]);
  const fechados = ESTANTE.filter((e) => e.nota);
  const horas = Math.round(fechados.reduce((s, e) => s + e.min, 0) / 60);
  // a sala escura: um foco de luz que acompanha a mão pela parede, e a cor do disco que ela aponta
  const lx = useMotionValue(0.5), slx = useSpring(lx, { stiffness: 30, damping: 14 });
  const px = useTransform(slx, (v) => `${(v * 100).toFixed(1)}%`);
  const foco = useMotionTemplate`radial-gradient(34% 70% at ${px} -8%, rgba(255,214,160,.16), rgba(255,214,160,.05) 55%, transparent 80%)`;
  const [cor, setCor] = useState(null);
  return (
    <div className="estante-sala" onPointerMove={(ev) => lx.set(ev.clientX / innerWidth)}>
      <div className="parede" style={{ backgroundImage: grao(0.55, 0.3 * g, 5) }} />
      <motion.div className="parede-foco" style={{ background: foco }} />
      <AnimatePresence>
        {cor && <motion.div key={cor.c + cor.x} className="parede-cor" style={{ background: `radial-gradient(22% 46% at ${cor.x}% ${cor.y}px, ${cor.c}, transparent 75%)` }}
          initial={{ opacity: 0 }} animate={{ opacity: 0.5 }} exit={{ opacity: 0, transition: { duration: 0.9 } }} transition={{ duration: 0.7 }} />}
      </AnimatePresence>
      <header className="estante-cab">
        <div>
          <h1>Tua estante</h1>
          <p>{fechados.length} discos fechados · {ESTANTE.length - fechados.length} na fila · {horas} horas de escuta</p>
        </div>
        <div className="fichario" role="tablist" aria-label="Organizar a estante">
          {MODOS.map(([k, r]) => (
            <button key={k} type="button" role="tab" aria-selected={modo === k} className="ficha" onClick={() => setModo(k)}>
              {modo === k && <motion.span layoutId="ficha-ativa" className="ficha-fundo" transition={mola} />}
              <svg className="ficha-forma" viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40 C 8 40, 9 6, 22 4 L 98 3 C 111 5, 112 40, 120 40 Z" /></svg>
              <span>{r}</span>
            </button>
          ))}
        </div>
      </header>
      <LayoutGroup>
        <div className="prateleiras">
          <div className="tabuas" style={{ backgroundImage: madeira(0.55) }} />
          <AnimatePresence mode="popLayout" initial={false}>
            {itens.map((e) => e.divisoria
              ? <motion.div key={e.key} layout className="slot divisoria" initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40 }} transition={mola}>
                  <div className="div-cartao"><span>{e.divisoria}</span></div>
                </motion.div>
              : <Lombada key={e.key} e={e} oculto={aberto?.e.key === e.key} onAbrir={(rect) => setAberto({ e, rect })} onCor={setCor} />)}
          </AnimatePresence>
        </div>
      </LayoutGroup>
      <AnimatePresence>{aberto && <DiscoNaMao key={aberto.e.key} e={aberto.e} rect={aberto.rect} onFechar={() => setAberto(null)} onReouvir={() => onReouvir(aberto.e)} />}</AnimatePresence>
    </div>
  );
}

function Lombada({ e, oculto, onAbrir, onCor, ref: refSlot }) {
  const { mola } = useAjuste();
  const [sobre, setSobre] = useState(false);
  const ref = useRef(null);
  const cor = lombadaCor(e), h = alturaDe(e.key), w = largDe(e.min), lacrado = !e.nota;
  // a cor do disco acende a parede atrás dele
  const luzDe = () => { const r = ref.current.getBoundingClientRect(), o = ref.current.closest(".estante-sala").getBoundingClientRect(); return { c: cor.fundo, x: (((r.left + r.width / 2) - o.left) / o.width) * 100, y: r.top + r.height / 2 - o.top }; };
  return (
    <motion.div ref={refSlot} layout className="slot" transition={mola} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} style={{ zIndex: sobre ? 5 : 1 }}>
      <motion.button ref={ref} type="button" className="lombada" data-lacrado={lacrado || undefined} data-hoje={e.dia === "hoje" || undefined}
        style={{ width: w, height: h, "--c": cor.fundo, "--t": cor.tinta, "--a": cor.acento, opacity: oculto ? 0 : 1 }}
        onPointerEnter={() => { setSobre(true); onCor?.(luzDe()); }} onPointerLeave={() => { setSobre(false); onCor?.(null); }} onFocus={() => { setSobre(true); onCor?.(luzDe()); }} onBlur={() => { setSobre(false); onCor?.(null); }}
        animate={{ y: sobre ? -16 : 0, scale: sobre ? 1.05 : 1 }} transition={{ type: "spring", stiffness: mola.stiffness * 1.6, damping: mola.damping * 0.8 }}
        onClick={() => onAbrir(ref.current.getBoundingClientRect())} aria-label={`${e.titulo}, ${e.artista}, ${e.ano}${e.nota ? `, ${e.nota} estrelas` : ", ainda lacrado"}`}>
        <span className="lomb-tit">{e.titulo}</span>
        <span className="lomb-art">{e.artista}</span>
        <span className="lomb-ano">{e.ano}</span>
        {lacrado && <i className="celofane" />}
      </motion.button>
      <motion.i className="lomb-sombra" animate={{ opacity: sobre ? 0.9 : 0.5, scaleX: sobre ? 1.3 : 1 }} transition={mola} style={{ width: w }} />
      <AnimatePresence>
        {sobre && !oculto && (
          <motion.div className="selo" initial={{ opacity: 0, y: 10, rotate: -6, scale: 0.9 }} animate={{ opacity: 1, y: 0, rotate: -2, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.95 }} transition={{ type: "spring", stiffness: 420, damping: 24 }} style={{ backgroundImage: grao(0.9, 0.25), bottom: h + 34, x: "-50%" }}>
            <b>{e.titulo}</b>
            {e.nota ? <><span className="selo-est">{"★".repeat(e.nota)}<i>{"★".repeat(5 - e.nota)}</i></span><span>fechado em {e.dia}</span></> : <span>{e.dia === "hoje" ? "tocando hoje" : "lacrado, na fila"}</span>}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* o disco sai da prateleira de lado, vem pro centro e gira de frente; virando, a crítica */
function DiscoNaMao({ e, rect, onFechar, onReouvir }) {
  const { mola, parallax } = useAjuste();
  const S = Math.min(innerWidth * 0.72, innerHeight * 0.62, 460);
  const T = Math.max(6, rect.width * (S / rect.height));
  const de = { x: rect.left + rect.width / 2 - innerWidth / 2, y: rect.top + rect.height / 2 - innerHeight / 2, scale: rect.height / S, rotateY: 90, rotateX: 0 };
  const [verso, setVerso] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const ctl = useAnimationControls();
  const mx = useMotionValue(0), my = useMotionValue(0);
  const tx = useSpring(useTransform(mx, (v) => v * 10 * parallax), { stiffness: 80, damping: 14 }), ty = useSpring(useTransform(my, (v) => -v * 8 * parallax), { stiffness: 80, damping: 14 });
  useEffect(() => { ctl.set(de); ctl.start({ x: 0, y: -10, scale: 1, rotateY: 0, transition: { ...mola, stiffness: mola.stiffness * 0.55, damping: mola.damping * 0.95 } }); }, []); // eslint-disable-line
  useEffect(() => { if (!saindo) ctl.start({ rotateY: verso ? 180 : 0, transition: mola }); }, [verso]); // eslint-disable-line
  const fechar = async () => { setSaindo(true); await ctl.start({ ...de, transition: { ...mola, stiffness: mola.stiffness * 0.7 } }); onFechar(); };
  useEffect(() => { const k = (ev) => { if (ev.key === "Escape") fechar(); }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }); // eslint-disable-line
  const cor = lombadaCor(e);
  return (
    <motion.div className="mao" initial={{ opacity: 0 }} animate={{ opacity: saindo ? 0 : 1 }} transition={{ duration: 0.5 }} onPointerMove={(ev) => { mx.set(ev.clientX / innerWidth - 0.5); my.set(ev.clientY / innerHeight - 0.5); }}>
      <button type="button" className="mao-fundo" onClick={fechar} aria-label="Devolver o disco pra estante" />
      <motion.div className="mao-inclina" style={{ rotateY: tx, rotateX: ty }}>
        <motion.div className="caixa" animate={ctl} style={{ width: S, height: S, marginLeft: -S / 2, marginTop: -S / 2, "--T": `${T}px`, "--S": `${S}px` }}>
          <div className="cx frente"><img src={capa(e)} alt={`Capa de ${e.titulo}`} /><div className="cx-brilho" />{!e.nota && <i className="celofane grande" />}</div>
          <div className="cx tras" style={{ backgroundImage: grao(0.9, 0.25) }}>
            <div className="tras-cab"><span>{e.artista}</span><span>{e.ano} · {GENERO[e.genero]}</span></div>
            <h2>{e.titulo}</h2>
            {e.nota ? <>
              <p className="tras-est">{"★".repeat(e.nota)}<i>{"★".repeat(5 - e.nota)}</i><span>{NOTAS[e.nota - 1]}</span></p>
              <blockquote style={{ filter: "url(#tinta-papel)" }}>{e.critica}</blockquote>
              <p className="tras-data">fechado em {e.dia} · {e.colecao}</p>
            </> : <p className="tras-data">{e.dia === "hoje" ? "na vitrola hoje" : "lacrado · entra na fila da jornada"} · {e.colecao}</p>}
            <button type="button" className="reouvir" onClick={onReouvir}>{e.nota ? "reouvir na sala" : "ouvir na sala"}</button>
          </div>
          <div className="cx lado esq" style={{ background: cor.fundo, color: cor.tinta }}><span>{e.titulo}</span></div>
          <div className="cx lado dir" style={{ background: cor.fundo }} />
          <div className="cx tampa cima" style={{ background: cor.fundo }} />
          <div className="cx tampa baixo" style={{ background: cor.fundo }} />
        </motion.div>
      </motion.div>
      <motion.div className="mao-acoes" initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: saindo ? 0 : 1 }} transition={{ delay: saindo ? 0 : 0.5 }}>
        <button type="button" className="fio-claro" onClick={() => setVerso((v) => !v)}>{verso ? "ver a capa" : "virar: tua crítica"}</button>
        <button type="button" className="fio-claro" onClick={fechar}>devolver pra estante</button>
      </motion.div>
    </motion.div>
  );
}

createRoot(document.getElementById("app")).render(<StrictMode><App /></StrictMode>);
