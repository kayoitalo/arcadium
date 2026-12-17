"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion, useAnimationFrame, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "framer-motion";
import { coverProxyUrl } from "@/lib/cover";
import { readTint } from "@/lib/cover-tint";
import { privateFetch } from "@/lib/http/private-fetch";
import type { ClassicsView, SpotifyConta } from "@/modules/classics/application/classics-service";
import type { ClassicTrack } from "@/modules/classics/domain/progress";
import { seloDoLado } from "@/modules/classics/domain/edicoes-originais";
import { REVIEW_MAX_CHARS } from "@/modules/classics/domain/review";
import { carrega, tintaDe } from "./foto";
import { Capa, Carimbo, Contracapa, Filtros, MOLA, Manga, NOTAS, Relogio, Tinta, VersoReal, Vinil, dois, grao, mmss, molaPesada } from "./kit";
import { PLAY_TEXTO, pedeAoSpotify, useNoAr } from "./no-spotify";
import { esqueceNaPorta, recebeNaPorta } from "./chegada";
import { useParteDeDentro } from "./parte-de-dentro";
import { useCapaBorrada } from "./borrada";
import { preparaEstante } from "./previa-estante";
import styles from "./sala.module.css";

type Edicao = ClassicsView["today"];
interface Dados { ed: Edicao; conta: SpotifyConta; passado: boolean }

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const curta = (dayKey: string) => `${Number(dayKey.slice(8))} · ${MESES[Number(dayKey.slice(5, 7)) - 1]}`;

/**
 * A Sala de Escuta: a câmara escura com o disco no centro. Hoje, a edição
 * aberta na folha (`slot`); com `dia`, um disco que já passou, pra reouvir.
 */
export function Sala({ dia, slot }: { dia: string | null; slot: number | null }) {
  // vindo pela porta do jornal, a folha de hoje já chega na mão: a sala abre sem carregar no escuro
  const [chegou] = useState(() => (dia ? null : recebeNaPorta()));
  useEffect(() => { esqueceNaPorta(); }, []);
  const [dados, setDados] = useState<Dados | null>(() => {
    if (!chegou) return null;
    const ed = slot !== null && chegou.outra?.slot === slot ? chegou.outra : chegou.today;
    return { ed, conta: chegou.spotify, passado: false };
  });
  const [erro, setErro] = useState<string | null>(null);
  const carregar = useCallback(async (init?: RequestInit) => {
    try {
      const response = await privateFetch(init ? "/api/classics" : dia ? `/api/classics?dia=${dia}&sala` : "/api/classics", { cache: "no-store", ...init });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload) throw new Error(payload?.error ?? "A sala não abriu agora.");
      if (dia && !init) {
        const edicoes = (payload.edicoes ?? []) as Edicao[];
        const ed = edicoes.find((e) => e.slot === slot) ?? edicoes.at(-1);
        if (!ed) throw new Error("Esse dia não teve disco no teu jornal.");
        setDados({ ed, conta: payload.spotify as SpotifyConta, passado: true });
      } else {
        const view = payload as ClassicsView;
        // o POST da crítica devolve a folha de hoje: num disco antigo, só a crítica vale
        setDados((atual) => {
          if (atual?.passado) {
            const mesmo = [view.today, view.outra].find((e) => e?.album.key === atual.ed.album.key);
            return { ...atual, ed: { ...atual.ed, review: mesmo?.review ?? atual.ed.review } };
          }
          const ed = slot !== null && view.outra?.slot === slot ? view.outra : view.today;
          return { ed, conta: view.spotify, passado: false };
        });
      }
      setErro(null);
      return true;
    } catch (error) { setErro((error as Error).message); return false; }
  }, [dia, slot]);
  useEffect(() => { void carregar(); }, [carregar]);
  const recarregar = useCallback(() => { void carregar(); }, [carregar]);
  const avaliar = useCallback(async (albumKey: string, rating: number, comment: string) => {
    const response = await privateFetch("/api/classics", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "REVIEW", albumKey, rating, comment: comment.trim() || null }) }).catch(() => null);
    const payload = response ? await response.json().catch(() => null) : null;
    if (!response?.ok || !payload) return false;
    const view = payload as ClassicsView;
    setDados((atual) => {
      if (!atual) return atual;
      const review = { rating, comment: comment.trim() || null };
      const ed = !atual.passado ? ([view.today, view.outra].find((e) => e?.dayKey === atual.ed.dayKey && e.slot === atual.ed.slot) ?? atual.ed) : atual.ed;
      return { ...atual, ed: { ...ed, review } };
    });
    return true;
  }, []);

  if (!dados) {
    return (
      <div className={styles.sala} data-vazia>
        <div className={styles.vazia}>
          {erro ? <><p>{erro}</p><button type="button" className={styles.fio} onClick={() => void carregar()}>tentar de novo</button></> : <p className={styles.acende}>acendendo a sala…</p>}
          <Link className={styles.fio} href="/classicos">voltar pro jornal</Link>
        </div>
      </div>
    );
  }
  if (!dados.ed.edition?.tracks.length) {
    return (
      <div className={styles.sala} data-vazia>
        <div className={styles.vazia}>
          <h1>{dados.ed.album.title}</h1>
          <p>A edição ainda está saindo da gráfica. A sala abre quando as faixas chegarem.</p>
          <Link className={styles.fio} href="/classicos">voltar pro jornal</Link>
        </div>
      </div>
    );
  }
  return (
    <MotionConfig reducedMotion="user">
      <Filtros />
      <Camara key={`${dados.ed.dayKey}-${dados.ed.slot}`} {...dados} chegou={Boolean(chegou)} tracks={dados.ed.edition.tracks} onRecarregar={recarregar} onAvaliar={avaliar} />
    </MotionConfig>
  );
}

/** A câmara: a capa no centro, a nuvem de luz por trás, a legenda, a linha fina e o caderno. */
function Camara({ ed, conta, passado, chegou, tracks, onRecarregar, onAvaliar }: Dados & {
  chegou: boolean; tracks: ClassicTrack[]; onRecarregar: () => void; onAvaliar: (albumKey: string, rating: number, comment: string) => Promise<boolean>;
}) {
  const reduzido = useReducedMotion();
  const total = useMemo(() => tracks.reduce((s, t) => s + t.durationSec, 0), [tracks]);
  const inicio = useMemo(() => { let acc = 0; return tracks.map((t) => { const x = acc; acc += t.durationSec; return x; }); }, [tracks]);
  const notas = useMemo(() => new Map((ed.story?.notas ?? []).map((n) => [n.faixa - 1, n.nota])), [ed.story]);
  const tres = useMemo(() => new Map((ed.story?.tres ?? []).map((t) => [t.faixa - 1, t.por])), [ed.story]);
  const ouvidas = useMemo(() => new Set(ed.progress.heard), [ed.progress.heard]);
  const meio = Math.ceil(tracks.length / 2);

  // ── as imagens: a edição original no Cover Art Archive; sem ela, a capa do Clássico ──
  const originais = ed.originais;
  const frente = coverProxyUrl(originais?.frente ?? ed.edition?.artworkUrl);
  const nuvem = useCapaBorrada(frente);
  const verso = coverProxyUrl(originais?.verso);
  // a capa dupla só abre como disco de verdade com a parte de dentro já carregada; sem ela, sai o encarte do Arcadium
  const { dupla, esq: dentroEsq, dir: dentroDir } = useParteDeDentro(originais?.dentro, originais?.dentroDir);
  const [rotulo, setRotulo] = useState("#c9b98f");
  useEffect(() => {
    let vivo = true;
    void carrega(coverProxyUrl(ed.edition?.artworkUrl)).then((img) => { if (vivo && img) setRotulo(tintaDe(readTint(img))); });
    return () => { vivo = false; };
  }, [ed.edition?.artworkUrl]);

  // ── o que toca: com o Spotify contando, vem de lá a cada 20 s, com a posição ──
  const controla = conta === "conta" && ed.spotify !== null;
  const [cutucada, setCutucada] = useState(0);
  const noAr = useNoAr(controla, ed.dayKey, ed.slot, onRecarregar, cutucada, passado);
  const noArIndex = noAr !== undefined ? noAr?.index ?? -1 : !passado ? ed.playing?.index ?? -1 : -1;
  // o que a pessoa acabou de pedir vale até o Spotify confirmar
  const [pedido, setPedido] = useState<{ tocando: boolean; index: number } | null>(null);
  useEffect(() => { setPedido(null); }, [noArIndex]);
  const [escolhida, setEscolhida] = useState(() => Math.max(0, noArIndex >= 0 ? noArIndex : ed.progress.heard.length < tracks.length ? tracks.findIndex((_, i) => !ed.progress.heard.includes(i)) : 0));
  useEffect(() => { if (noArIndex >= 0) setEscolhida(noArIndex); }, [noArIndex]);
  const [embed, setEmbed] = useState(false);
  const index = Math.max(0, Math.min(tracks.length - 1, pedido?.index ?? (noArIndex >= 0 ? noArIndex : escolhida)));
  const tocando = pedido?.tocando ?? (noArIndex >= 0 || embed);
  const f = tracks[index];

  // a posição da faixa no ar: pela leitura do Spotify, andando sozinha entre uma leitura e outra
  const desde = noAr ? noAr.lidoEm - noAr.progressMs : null;
  const pos = useMotionValue(0), decorrido = useMotionValue(inicio[index] ?? 0);
  const [caderno, setCaderno] = useState(false);
  const avisouFim = useRef(false);
  const quadro = useRef({ desde, index, noArIndex, pedido });
  quadro.current = { desde, index, noArIndex, pedido };
  useAnimationFrame(() => {
    const q = quadro.current, t = tracks[q.index];
    const p = t && q.desde !== null && q.noArIndex === q.index && !q.pedido ? Math.min(t.durationSec, Math.max(0, (Date.now() - q.desde) / 1000)) : 0;
    pos.set(p); decorrido.set((inicio[q.index] ?? 0) + p);
    // o disco acabou com a sala aberta: o caderno sobe sozinho
    if (t && q.index === tracks.length - 1 && p >= t.durationSec - 1.5 && !avisouFim.current) { avisouFim.current = true; setCaderno(true); }
  });
  const fechou = ed.progress.complete;
  const fechouAntes = useRef(fechou);
  useEffect(() => { if (fechou && !fechouAntes.current) setCaderno(true); fechouAntes.current = fechou; }, [fechou]);

  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const cutuca = useRef(0);
  useEffect(() => () => window.clearTimeout(cutuca.current), []);
  const pede = async (acao: "tocar" | "parar", faixa = index) => {
    if (!controla) { setEscolhida(faixa); if (acao === "tocar" && ed.spotify) setEmbed(true); return; }
    if (ocupado) return;
    setOcupado(true); setAviso(null);
    const resposta = await pedeAoSpotify(acao === "parar" ? { action: "PAUSE" } : { action: "PLAY", slot: ed.slot, position: faixa, ...(passado ? { dia: ed.dayKey } : {}) });
    setOcupado(false);
    const outcome = resposta?.outcome ?? "erro";
    if (outcome === "tocando" || outcome === "pausado") {
      setPedido({ tocando: outcome === "tocando", index: faixa });
      window.clearTimeout(cutuca.current); cutuca.current = window.setTimeout(() => setCutucada((n) => n + 1), 1400);
    } else setAviso(PLAY_TEXTO[outcome] ?? PLAY_TEXTO.erro);
  };
  const ir = (i: number) => { setEscolhida(i); if (controla && (tocando || passado)) void pede("tocar", i); else if (controla) setPedido(null); };

  // ── a nuvem: a capa desfeita em luz atrás de tudo, respirando enquanto toca ──
  const resp = useMotionValue(0);
  useAnimationFrame((t) => { if (tocando && !reduzido) resp.set((Math.sin(t / 900) * 0.5 + Math.sin(t / 370) * 0.3 + Math.sin(t / 1700) * 0.2) * 0.5 + 0.5); });
  const escala = useSpring(useTransform(resp, [0, 1], [1.12, 1.2]), { stiffness: 40, damping: 18 });
  const opac = useTransform(resp, [0, 1], [0.5, 0.78]);

  // ── o encarte: abre pelo botão ou pela capa, fecha com Esc ──
  const [aberto, setAberto] = useState(false);
  const [virada, setVirada] = useState(false);
  const palco = useRef<HTMLDivElement>(null);
  const [cabe, setCabe] = useState(1);
  useEffect(() => {
    const mede = () => { const w = palco.current?.offsetWidth || 1; setCabe(Math.min(1, (window.innerWidth * 0.9) / (w * 2))); };
    mede(); window.addEventListener("resize", mede); return () => window.removeEventListener("resize", mede);
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") setAberto(false); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  const abrir = () => { setVirada(false); setAberto(true); };
  // aberto, o álbum deita um pouco e segue a mão; fechado, a capa acompanha a mão pela sala inteira
  const abre = useSpring(0, { stiffness: 60, damping: 16 });
  useEffect(() => { abre.set(aberto ? 1 : 0); }, [aberto, abre]);
  const mx = useMotionValue(0), my = useMotionValue(0);
  const sx = useSpring(mx, { stiffness: 60, damping: 16 }), sy = useSpring(my, { stiffness: 60, damping: 16 });
  // aberto, inclina menos: o encarte é duas vezes mais largo e a borda de perto sairia da tela
  const rx = useTransform<number, number>([sy, abre], ([y, a]) => (7 - y * 6) * a - y * 8 * (1 - a));
  const ry = useTransform<number, number>([sx, abre], ([x, a]) => x * 5 * a + x * 11 * (1 - a));
  // a capa dupla: a frente gira pela lombada da esquerda e mostra o lado de dentro
  const giro = useSpring(0, molaPesada(0.3, 0.95));
  // enquanto o encarte gira, o papel fica sem o filtro de tinta: ninguém lê o grão com a folha em movimento
  const [girando, setGirando] = useState(false);
  useEffect(() => {
    const comeca = giro.on("animationStart", () => setGirando(true));
    const para = giro.on("animationComplete", () => setGirando(false));
    return () => { comeca(); para(); };
  }, [giro]);
  useEffect(() => { giro.set(aberto && dupla ? -180 : 0); }, [aberto, dupla, giro]);
  const frenteVis = useTransform(giro, (v) => (v > -90 ? 1 : 0));
  const dentroVis = useTransform(giro, (v) => (v <= -90 ? 1 : 0));
  const sombraGiro = useTransform(giro, [0, -90, -180], [0, 0.55, 0]);
  const baseVis = useTransform(giro, [0, -4], [0, 1]);
  const lado = index < meio ? 0 : 1;
  const selo = seloDoLado(originais, index, tracks.length);
  const seloSrc = coverProxyUrl(selo);

  const fichaDe: Array<[string, string]> = [["Gênero", ed.album.genre], ["Faixas", String(tracks.length)], ["Duração", mmss(total)], ...(originais ? [["Edição", originais.edicao] as [string, string]] : [])];
  const versoEl = <VersoReal src={verso} alt={`Verso de ${ed.album.title}`} reserva={<Contracapa titulo={ed.album.title} artista={ed.album.artist} ano={ed.album.year} faixas={tracks} ficha={fichaDe} />} />;
  // a sala ocupa a tela que sobra embaixo da barra, medida de verdade: a barra muda de altura com a largura
  const salaRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = salaRef.current;
    if (!el) return;
    const mede = () => el.style.setProperty("--topo", `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
    mede();
    window.addEventListener("resize", mede);
    return () => window.removeEventListener("resize", mede);
  }, []);
  const fonte = !originais ? "a capa é a que o Clássico já usa" : `imagens do Cover Art Archive · ${originais.edicao}`;

  return (
    <div ref={salaRef} className={styles.sala} data-aberto={aberto || undefined} data-dupla={dupla || undefined} data-girando={girando || undefined}
      onPointerMove={(e) => { mx.set(e.clientX / window.innerWidth - 0.5); my.set(e.clientY / window.innerHeight - 0.5); }}>
      <motion.div className={styles.ambiente} data-pronta={nuvem ? true : undefined} style={{ backgroundImage: nuvem ? `url(${nuvem})` : frente ? `url(${frente})` : `radial-gradient(circle at 40% 40%, ${rotulo}, #050403 70%)`, scale: escala, opacity: opac }} />
      <div className={styles.veu} />
      {/* vindo pela porta, a sala nasce do mesmo escuro da tinta que cobriu o jornal */}
      {chegou && !reduzido && <motion.div className={styles.chegada} initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 1.1, delay: 0.15, ease: [0.3, 0, 0.2, 1] }} aria-hidden="true" />}
      <nav className={styles.topo} aria-label="Sala de Escuta">
        <Link href="/classicos" className={styles.fio}>← o jornal</Link>
        <span>{passado ? `Reouvindo · edição de ${curta(ed.dayKey)}` : ed.slot > 0 ? "A Sala · 2ª edição de hoje" : "A Sala · o disco de hoje"}</span>
        <Link href="/classicos/estante" className={styles.fio} onPointerEnter={preparaEstante} onFocus={preparaEstante} onTouchStart={preparaEstante}>tua estante →</Link>
      </nav>
      <div className={styles.centro}>
        <motion.div className={styles.livroPalco} animate={{ scale: aberto ? cabe : 1, y: aberto ? "4vh" : 0 }} transition={molaPesada(0.45)}>
          <motion.div ref={palco} className={styles.palco} style={{ rotateX: rx, rotateY: ry }} animate={{ x: aberto ? (dupla ? "50%" : "-50%") : "0%" }} transition={molaPesada(0.45, 0.95)}>
            <motion.i className={styles.livroSombra} style={{ opacity: abre }} />
            <motion.div className={styles.vinil} animate={{ y: tocando ? (aberto ? "2%" : "-4%") : "-2%", x: tocando ? (aberto ? (dupla ? "64%" : "128%") : "62%") : "4%" }} transition={molaPesada(0.4)}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={lado} className={styles.vinilLado} initial={{ rotateY: -90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} exit={{ rotateY: 90, opacity: 0 }} transition={MOLA}>
                  <Vinil tocando={tocando} rotulo={rotulo} titulo={ed.album.title} lado={lado ? "Lado B" : "Lado A"} selo={seloSrc} />
                </motion.div>
              </AnimatePresence>
            </motion.div>
            {dupla && (
              <motion.div className={styles.gfBase} style={{ ...dentroDir, opacity: baseVis }} onClick={() => setAberto(false)}>
                <i className={styles.gfBaseLombada} />
                <motion.i className={styles.gfBaseLuz} style={{ opacity: sombraGiro }} />
              </motion.div>
            )}
            <motion.div className={styles.gfCapa} style={{ rotateY: giro }}>
              <motion.div className={styles.gfFrente} style={{ opacity: frenteVis }} onClick={() => (aberto ? setAberto(false) : abrir())} role="button" tabIndex={0} aria-label={aberto ? `Capa de ${ed.album.title}: fecha o encarte` : `Capa de ${ed.album.title}: abre o encarte`}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); if (aberto) setAberto(false); else abrir(); } }}>
                <Manga frente={<Capa src={frente} titulo={ed.album.title} artista={ed.album.artist} />} alt={`Capa de ${ed.album.title}`} virada={virada} verso={versoEl} vivo={tocando} inclina={!aberto} />
                {!dupla && <motion.i className={styles.dobra} style={{ opacity: abre }} />}
              </motion.div>
              {dupla && <motion.div className={styles.gfDentro} style={{ ...dentroEsq, opacity: dentroVis }} onClick={() => setAberto(false)}><i /></motion.div>}
            </motion.div>
            {!dupla && (
              <motion.div className={styles.livroDir} initial={false} animate={{ rotateY: aberto ? 0 : -179 }}
                transition={aberto ? { ...molaPesada(0.35, 0.9), delay: 0.12 } : molaPesada(0.5)}
                style={{ backgroundImage: grao(0.9, 0.28) }} aria-hidden={!aberto} inert={!aberto}>
                <PapelEncarte ed={ed} tracks={tracks} index={index} ouvidas={ouvidas} notas={notas} tres={tres} onIr={ir} />
              </motion.div>
            )}
          </motion.div>
        </motion.div>
        <motion.div className={styles.legenda} animate={{ opacity: aberto || caderno ? 0 : 1, y: aberto || caderno ? 16 : 0 }} transition={MOLA} aria-hidden={aberto || caderno} aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.div key={index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }}>
              <p className={styles.legendaFaixa}><span>{dois(index + 1)}</span>{f.name}{tres.has(index) && <em>uma das três</em>}</p>
              {notas.get(index) && <p className={styles.legendaNota}><Tinta texto={notas.get(index) ?? ""} atraso={0.3} passo={0.05} /></p>}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
      <div className={styles.base}>
        <LinhaFina tracks={tracks} total={total} inicio={inicio} decorrido={decorrido} ouvidas={ouvidas} tres={tres} index={index} onIr={ir} />
        <div className={styles.pe}>
          <span className={styles.tempo}>{noArIndex === index && !pedido ? <><Relogio valor={pos} /> de {mmss(f.durationSec)}</> : mmss(f.durationSec)}</span>
          {(controla || ed.spotify) && <button type="button" className={styles.fio} disabled={ocupado} onClick={() => (tocando ? (controla ? void pede("parar") : setEmbed(false)) : void pede("tocar"))}>{tocando ? "pausar" : passado && ed.progress.complete ? "reouvir" : "tocar"}</button>}
          <button type="button" className={styles.fio} onClick={() => (aberto ? setAberto(false) : abrir())} aria-expanded={aberto}>{aberto ? "fechar o encarte" : "abrir o encarte"}</button>
          <button type="button" className={styles.fioParado} disabled={aberto} onClick={() => setVirada((v) => !v)}>{virada ? "ver a frente" : "virar a capa"}</button>
          <button type="button" className={styles.fio} onClick={() => setCaderno((c) => !c)} aria-expanded={caderno}>{caderno ? "fechar o caderno" : "abrir o caderno"}</button>
          {aviso && <span className={styles.aviso} role="status">{aviso}{ed.spotify && <> · <a href={ed.spotify.url} target="_blank" rel="noreferrer">abrir no Spotify</a></>}</span>}
          {!ed.spotify && <span className={styles.aviso}>esse disco não achou edição no Spotify</span>}
          <span className={styles.fonte}>{fonte}</span>
        </div>
        <AnimatePresence initial={false}>
          {embed && ed.spotify && !controla && (
            <motion.div className={styles.embed} initial={{ height: 0, opacity: 0 }} animate={{ height: 152, opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={MOLA}>
              <iframe title={`${ed.album.title} no Spotify`} src={`https://open.spotify.com/embed/album/${ed.spotify.uri.split(":").pop()}?utm_source=generator&theme=0`} width="100%" height="152" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy" />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {caderno && <motion.div key="veu" className={styles.cadernoVeu} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.4 }} onClick={() => setCaderno(false)} aria-hidden="true" />}
        {caderno && (
          <motion.div key="caderno" className={styles.cadernoLugar} initial={{ y: 60, opacity: 0, rotate: 2 }} animate={{ y: 0, opacity: 1, rotate: -1 }} exit={{ y: 60, opacity: 0 }} transition={MOLA}>
            <Caderno ed={ed} fechou={fechou} onAvaliar={onAvaliar} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** O lado de dentro do encarte do Arcadium: as faixas por lado, a nota da que toca e a ficha. */
function PapelEncarte({ ed, tracks, index, ouvidas, notas, tres, onIr }: {
  ed: Edicao; tracks: ClassicTrack[]; index: number; ouvidas: Set<number>; notas: Map<number, string>; tres: Map<number, string>; onIr: (i: number) => void;
}) {
  const meio = Math.ceil(tracks.length / 2);
  const f = tracks[index];
  return (
    <div className={styles.papel}>
      <div className={styles.papelCab}><b>{ed.album.title}</b><span>{ed.album.artist} · {ed.album.year}</span></div>
      <div className={styles.papelCols}>
        {[tracks.slice(0, meio), tracks.slice(meio)].map((metade, l) => (
          <div key={l}>
            <h4>Lado {l ? "B" : "A"}</h4>
            {metade.map((fx, k) => {
              const i = l ? meio + k : k, ao = i === index;
              return (
                <button type="button" key={`${i}${fx.name}`} className={styles.papelFx} data-ao={ao || undefined} data-ok={ouvidas.has(i) || undefined} onClick={() => onIr(i)}>
                  <span className={styles.papelN}>{dois(i + 1)}</span>
                  <span className={styles.papelNome}>{fx.name}{ao && <Sublinha />}</span>
                  <span className={styles.papelD}>{mmss(fx.durationSec)}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>
      <div className={styles.papelNota}>
        <AnimatePresence mode="wait">
          <motion.div key={index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <h5>{f?.name}</h5>
            <p className={styles.tinta}>{notas.get(index) ? <Tinta texto={notas.get(index) ?? ""} passo={0.04} /> : ed.album.why}</p>
            {tres.get(index) && <p className={styles.papelTres}>Uma das três que fizeram o disco, {tres.get(index)?.replace(/\.$/, "")}.</p>}
          </motion.div>
        </AnimatePresence>
      </div>
      <dl className={styles.papelFicha}>
        <div><dt>Gênero</dt><dd>{ed.album.genre}</dd></div>
        {ed.originais && <div><dt>Edição</dt><dd>{ed.originais.edicao}</dd></div>}
        <div><dt>No jornal</dt><dd>edição nº {ed.editionNo}, {curta(ed.dayKey)}</dd></div>
      </dl>
    </div>
  );
}

const Sublinha = () => (
  <svg className={styles.sublinha} viewBox="0 0 200 12" preserveAspectRatio="none" aria-hidden="true">
    <motion.path d="M2 7 C 50 3, 110 10, 198 5" stroke="#c8371e" strokeWidth="3" strokeLinecap="round" fill="none" vectorEffect="non-scaling-stroke"
      initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ type: "spring", stiffness: 60, damping: 18 }} />
  </svg>
);

/** A linha fina do disco: enche com o que já tocou, e cada faixa é uma marca que dá pra clicar. */
function LinhaFina({ tracks, total, inicio, decorrido, ouvidas, tres, index, onIr }: {
  tracks: ClassicTrack[]; total: number; inicio: number[]; decorrido: MotionValue<number>; ouvidas: Set<number>; tres: Map<number, string>; index: number; onIr: (i: number) => void;
}) {
  const enche = useTransform(decorrido, (v) => v / Math.max(1, total));
  return (
    <div className={styles.linha}>
      <motion.i className={styles.linhaEnche} style={{ scaleX: enche }} />
      {tracks.map((fx, i) => (
        <button key={`${i}${fx.name}`} type="button" style={{ left: `${(inicio[i] / Math.max(1, total)) * 100}%` }} className={styles.marca}
          data-tres={tres.has(i) || undefined} data-ok={ouvidas.has(i) || undefined} data-ao={i === index || undefined}
          onClick={() => onIr(i)} aria-label={`${dois(i + 1)} ${fx.name}`} title={`${dois(i + 1)} ${fx.name}`} />
      ))}
    </div>
  );
}

/** O caderno: a nota em estrelas e a crítica, que vão pro jornal; com o disco fechado, o carimbo. */
function Caderno({ ed, fechou, onAvaliar }: { ed: Edicao; fechou: boolean; onAvaliar: (albumKey: string, rating: number, comment: string) => Promise<boolean> }) {
  const [nota, setNota] = useState(ed.review?.rating ?? 0), [mira, setMira] = useState(0);
  const [texto, setTexto] = useState(ed.review?.comment ?? "");
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "falhou">("");
  const ver = mira || nota;
  const mudou = nota !== (ed.review?.rating ?? 0) || texto.trim() !== (ed.review?.comment ?? "");
  const salvar = async () => {
    if (!nota) return;
    setEstado("salvando");
    setEstado((await onAvaliar(ed.album.key, nota, texto)) ? "salvo" : "falhou");
  };
  return (
    <section className={styles.caderno} style={{ backgroundImage: grao(0.9, 0.22) }} aria-label="Caderno de anotações">
      <div className={styles.cadernoCab}>
        <b>Crítica do leitor</b>
        <div className={styles.estrelas} onPointerLeave={() => setMira(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <motion.button key={n} type="button" data-on={n <= ver || undefined} aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`} aria-pressed={nota === n}
              onPointerEnter={() => setMira(n)} onClick={() => { setNota(n); setEstado(""); }} whileHover={{ y: -3, rotate: -10 }} whileTap={{ scale: 0.8 }} transition={MOLA}>★</motion.button>
          ))}
          <span>{ver ? NOTAS[ver - 1] : "quantas estrelas?"}</span>
        </div>
      </div>
      <textarea className={styles.pautado} rows={3} value={texto} maxLength={REVIEW_MAX_CHARS} onChange={(e) => { setTexto(e.target.value); setEstado(""); }} placeholder="o que ficou do disco" aria-label="Tua crítica" />
      <div className={styles.cadernoPe}>
        <button type="button" className={styles.fioTinta} disabled={!nota || !mudou || estado === "salvando"} onClick={() => void salvar()}>
          {estado === "salvando" ? "guardando…" : ed.review ? "reescrever a crítica" : "guardar no jornal"}
        </button>
        <span role="status">{estado === "salvo" ? "guardada na tua estante" : estado === "falhou" ? "não deu pra guardar agora" : !nota ? "a crítica pede pelo menos uma estrela" : ""}</span>
      </div>
      {fechou && (
        <div className={styles.cadernoFechou}>
          <Carimbo texto="fechado" sub={`edição de ${curta(ed.dayKey)}`} giro={-6} tam={0.62} gotas={false} />
        </div>
      )}
    </section>
  );
}
