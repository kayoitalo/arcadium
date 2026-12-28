"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, MotionConfig, motion, useAnimationFrame, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "framer-motion";
import { coverProxyUrl } from "@/lib/cover";
import { readTint } from "@/lib/cover-tint";
import { privateFetch } from "@/lib/http/private-fetch";
import type { ClassicsView, SpotifyConta } from "@/modules/classics/application/classics-view";
import type { ClassicTrack } from "@/modules/classics/domain/progress";
import { seloDoLado } from "@/modules/classics/domain/edicoes-originais";
import { CONTEXTO_MAX_CHARS, FAMILIARIDADES, FAMILIARIDADE_LABEL, REVIEW_MAX_CHARS } from "@/modules/classics/domain/review";
import { useRascunho, type SalvaCritica } from "./critica";
import { FAVORITA_NOTA_MAX, type Favorita } from "@/modules/classics/domain/favoritas";
import { carrega, tintaDe } from "./foto";
import { Capa, Carimbo, Contracapa, Filtros, MOLA, Manga, NOTAS, Relogio, Tinta, VersoReal, Vinil, dois, grao, linhasDaFicha, mmss, molaPesada, reduzido as menosMovimento } from "./kit";
import { PLAY_TEXTO, buscaNoSpotify, pedeAoSpotify, useNoAr } from "./no-spotify";
import { esqueceNaPorta, lerFolha, recebeNaPorta } from "./chegada";
import { capaPronta, cobre, criaVoo, largaVoo, pegaVoo, soltaCapa, temVoo, voa } from "./voo";
import { useParteDeDentro } from "./parte-de-dentro";
import { useCapaBorrada } from "./borrada";
import { preparaEstante } from "./previa-estante";
import styles from "./sala.module.css";
import { useAmigo, useVisita } from "@/components/layout/visita";

type Edicao = ClassicsView["today"];
/** `marcavel`: dá pra marcar "ouvi" nela (um disco que já passou, ou a edição mais nova de hoje). */
interface Dados { ed: Edicao; conta: SpotifyConta; passado: boolean; marcavel: boolean }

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
    return { ed, conta: chegou.spotify, passado: false, marcavel: ed === chegou.today };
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
        setDados({ ed, conta: payload.spotify as SpotifyConta, passado: true, marcavel: true });
      } else {
        const view = payload as ClassicsView;
        // o POST da crítica devolve a folha de hoje: num disco antigo, só a crítica vale
        setDados((atual) => {
          if (atual?.passado) {
            const mesmo = [view.today, view.outra].find((e) => e?.album.key === atual.ed.album.key);
            return { ...atual, ed: { ...atual.ed, review: mesmo?.review ?? atual.ed.review } };
          }
          const ed = slot !== null && view.outra?.slot === slot ? view.outra : view.today;
          return { ed, conta: view.spotify, passado: false, marcavel: ed === view.today };
        });
      }
      setErro(null);
      return true;
    } catch (error) { setErro((error as Error).message); return false; }
  }, [dia, slot]);
  useEffect(() => { void carregar(); }, [carregar]);
  const recarregar = useCallback(() => { void carregar(); }, [carregar]);
  const avaliar = useCallback<SalvaCritica>(async (albumKey, critica, volta) => {
    const response = await privateFetch("/api/classics", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "REVIEW", albumKey, ...critica, volta }) }).catch(() => null);
    const payload = response ? await response.json().catch(() => null) : null;
    if (!response?.ok || !payload) return false;
    // a resposta é a folha de hoje; num disco que já passou, a edição dele é lida de novo, com a crítica guardada
    if (dia) { await carregar(); return true; }
    const view = payload as ClassicsView;
    setDados((atual) => (atual ? { ...atual, ed: [view.today, view.outra].find((e) => e?.dayKey === atual.ed.dayKey && e.slot === atual.ed.slot) ?? atual.ed } : atual));
    return true;
  }, [dia, carregar]);

  // o "ouvi" do amigo daqui da sala: hoje, conta no disco do dia; num disco que já passou, é uma volta
  const ouvir = useCallback(async (albumKey: string, faixas: number[], marcada: boolean) => {
    const response = await privateFetch("/api/classics", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "OUVI", albumKey, faixas, marcada }) }).catch(() => null);
    return response?.ok ? carregar() : false;
  }, [carregar]);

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
      <Camara key={`${dados.ed.dayKey}-${dados.ed.slot}`} {...dados} tracks={dados.ed.edition.tracks} onRecarregar={recarregar} onAvaliar={avaliar} onOuvir={ouvir} />
    </MotionConfig>
  );
}

/** A câmara: a capa no centro, a nuvem de luz por trás, a legenda, a linha fina e o caderno. */
function Camara({ ed, conta, passado, marcavel, tracks, onRecarregar, onAvaliar, onOuvir }: Dados & {
  tracks: ClassicTrack[]; onRecarregar: () => void; onOuvir: (albumKey: string, faixas: number[], marcada: boolean) => Promise<boolean>; onAvaliar: SalvaCritica;
}) {
  const reduzido = useReducedMotion();
  const total = useMemo(() => tracks.reduce((s, t) => s + t.durationSec, 0), [tracks]);
  const inicio = useMemo(() => { let acc = 0; return tracks.map((t) => { const x = acc; acc += t.durationSec; return x; }); }, [tracks]);
  const notas = useMemo(() => new Map((ed.story?.notas ?? []).map((n) => [n.faixa - 1, n.nota])), [ed.story]);
  const tres = useMemo(() => new Map((ed.story?.tres ?? []).map((t) => [t.faixa - 1, t.por])), [ed.story]);
  // num disco que já passou, o que foi ouvido depois também acende
  const ouvidas = useMemo(() => new Set([...ed.progress.heard, ...(ed.depois?.faixas ?? [])]), [ed.progress.heard, ed.depois?.faixas]);
  const meio = Math.ceil(tracks.length / 2);

  // ── as favoritas: a marca vale na hora; se o banco recusar, volta como estava ──
  const [favs, setFavs] = useState<Map<number, string | null>>(() => new Map((ed.favoritas ?? []).map((f) => [f.i, f.nota])));
  const chaveFavs = JSON.stringify(ed.favoritas ?? []);
  const favsEnviando = useRef(0);
  const favsAgora = useRef(favs);
  favsAgora.current = favs;
  useEffect(() => { if (!favsEnviando.current) setFavs(new Map((JSON.parse(chaveFavs) as Favorita[]).map((f) => [f.i, f.nota]))); }, [chaveFavs]);
  const [bilhete, setBilhete] = useState<number | null>(null);
  const marcar = useCallback(async (i: number, marcada: boolean, nota: string | null) => {
    // o "antes" sai da última tela, não do updater: o updater pode rodar só no próximo render, depois da resposta
    const antes = favsAgora.current;
    setFavs((atual) => { const nova = new Map(atual); if (marcada) nova.set(i, nota); else nova.delete(i); return nova; });
    favsEnviando.current++;
    const response = await privateFetch("/api/classics", { method: "POST", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "FAVORITA", albumKey: ed.album.key, faixa: i, marcada, nota }) }).catch(() => null);
    const payload = response?.ok ? await response.json().catch(() => null) as { favoritas?: Favorita[] } | null : null;
    favsEnviando.current--;
    if (payload?.favoritas) { setFavs(new Map(payload.favoritas.map((f) => [f.i, f.nota]))); return true; }
    setFavs(antes);
    return false;
  }, [ed.album.key]);
  // a estrela: a primeira vez marca e abre o bilhete; depois, só abre o bilhete (desmarcar fica lá, sem perder a anotação sem querer)
  // na visita as estrelas só mostram as favoritas do dono: nada marca, nada abre o bilhete
  const visita = useVisita() !== null;
  const estrela = (i: number) => { if (visita) return; if (!favs.has(i)) void marcar(i, true, null); setBilhete(i); };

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
  const fechou = ed.progress.complete || Boolean(ed.depois?.fechouEm);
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

  const fichaDe: Array<[string, string]> = [["Gênero", ed.album.genre], ["Faixas", String(tracks.length)], ["Duração", mmss(total)], ...(originais ? [["Edição", originais.edicao] as [string, string]] : []), ...linhasDaFicha(ed.creditos).slice(0, 3)];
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

  // ── a passagem: a capa recortada do jornal pousa aqui; voltando, ela sai daqui pro buraco do papel ──
  const frenteRef = useRef<HTMLDivElement>(null);
  // o que entra e sai em volta da capa: a barra de cima, a legenda, o pé e o vinil
  const partes = () => { const s = salaRef.current; return s ? [styles.topo, styles.vinil, styles.legenda, styles.base].map((c) => s.querySelector(`.${c}`)).filter((el): el is Element => Boolean(el)) : []; };
  useLayoutEffect(() => {
    const sala = salaRef.current, frente = frenteRef.current;
    if (!temVoo("sala")) return;
    if (!sala || !frente || menosMovimento() || !pegaVoo("sala")) { largaVoo(); return; }
    // até a capa pousar, a sala fica sem nada em volta dela: é o escuro do voo que está na tela
    sala.dataset.chegando = "";
    let vivo = true;
    const raf = requestAnimationFrame(() => {
      const r = frente.getBoundingClientRect();
      // o jornal mandou a capa pra uma estimativa; aqui ela corrige pro lugar exato e pousa
      void voa({ left: r.left, top: r.top, width: r.width, height: r.height }, 420, { arco: 0 }).then(async () => {
        const img = frente.querySelector("img");
        if (img && !img.complete) await Promise.race([img.decode().catch(() => {}), new Promise((ok) => window.setTimeout(ok, 700))]);
        if (!vivo) return;
        delete sala.dataset.chegando;
        largaVoo({ some: 320 });
        // a sala acende em volta da capa: cada parte abre de cima pra baixo (só a máscara: quem move essas partes é a mola delas)
        partes().forEach((el, k) => el.animate([{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(-60px -60px -60px -60px)" }],
          { duration: 380, delay: 120 + k * 60, easing: "cubic-bezier(.2,.8,.2,1)", fill: "backwards" }));
      });
    });
    return () => { vivo = false; cancelAnimationFrame(raf); if (sala) delete sala.dataset.chegando; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // a volta: a capa só voa se a folha que o jornal vai abrir é a deste disco
  const router = useRouter();
  const amigo = useAmigo();
  useEffect(() => { router.prefetch("/classicos"); }, [router]);
  const saindo = useRef(false);
  const voltar = (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const sala = salaRef.current, frente = frenteRef.current;
    const casa = !passado && lerFolha(amigo !== null)?.today.album.key === ed.album.key;
    if (!sala || !frente || !casa || aberto || virada || menosMovimento()) return;
    e.preventDefault();
    if (saindo.current) return;
    saindo.current = true;
    void (async () => {
      // a sala se recolhe em volta da capa
      await Promise.all(partes().map((el, k) => el.animate([{ clipPath: "inset(-60px -60px -60px -60px)" }, { clipPath: "inset(0 0 100% 0)" }],
        { duration: 220, delay: k * 30, easing: "cubic-bezier(.5,0,.8,.4)", fill: "forwards" }).finished.catch(() => {})));
      const r = frente.getBoundingClientRect();
      criaVoo({ sentido: "jornal", de: { left: r.left, top: r.top, width: r.width, height: r.height }, src: frente.querySelector("img")?.currentSrc || coverProxyUrl(ed.edition?.artworkUrl),
        para: coverProxyUrl(ed.edition?.artworkUrl), cor: rotulo, topo: Math.max(0, sala.getBoundingClientRect().top), prazo: 1800 });
      await capaPronta();
      soltaCapa();
      frente.style.visibility = "hidden";
      // o escuro da passagem cobre a sala num instante: é por cima dele que o jornal sobe
      await cobre(200);
      router.push("/classicos");
    })();
  };

  return (
    <div ref={salaRef} className={styles.sala} data-aberto={aberto || undefined} data-dupla={dupla || undefined} data-girando={girando || undefined}
      onPointerMove={(e) => { mx.set(e.clientX / window.innerWidth - 0.5); my.set(e.clientY / window.innerHeight - 0.5); }}>
      <motion.div className={styles.ambiente} data-pronta={nuvem ? true : undefined} style={{ backgroundImage: nuvem ? `url(${nuvem})` : frente ? `url(${frente})` : `radial-gradient(circle at 40% 40%, ${rotulo}, #050403 70%)`, scale: escala, opacity: opac }} />
      <div className={styles.veu} />
      <nav className={styles.topo} aria-label="Sala de Escuta">
        <Link href="/classicos" className={styles.fio} onClick={voltar}>← o jornal</Link>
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
              <motion.div ref={frenteRef} className={styles.gfFrente} style={{ opacity: frenteVis }} onClick={() => (aberto ? setAberto(false) : abrir())} role="button" tabIndex={0} aria-label={aberto ? `Capa de ${ed.album.title}: fecha o encarte` : `Capa de ${ed.album.title}: abre o encarte`}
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
                <PapelEncarte ed={ed} tracks={tracks} index={index} ouvidas={ouvidas} notas={notas} tres={tres} favs={favs} onIr={ir} onEstrela={estrela} />
              </motion.div>
            )}
          </motion.div>
        </motion.div>
        <motion.div className={styles.legenda} animate={{ opacity: aberto || caderno ? 0 : 1, y: aberto || caderno ? 16 : 0 }} transition={MOLA} aria-hidden={aberto || caderno} aria-live="polite">
          <AnimatePresence mode="wait">
            <motion.div key={index} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.4 } }}>
              <p className={styles.legendaFaixa}><span>{dois(index + 1)}</span>{f.name}{tres.has(index) && <em>uma das três</em>}
                <Estrela marcada={favs.has(index)} nome={f.name} onClick={() => estrela(index)} /></p>
              {favs.get(index)
                ? <button type="button" className={styles.legendaLapis} onClick={() => setBilhete(index)}>{favs.get(index)}</button>
                : notas.get(index) && <p className={styles.legendaNota}><Tinta texto={notas.get(index) ?? ""} atraso={0.3} passo={0.05} /></p>}
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>
      <div className={styles.base}>
        <LinhaFina tracks={tracks} total={total} inicio={inicio} decorrido={decorrido} ouvidas={ouvidas} tres={tres} favs={favs} index={index} onIr={ir} />
        <div className={styles.pe}>
          <span className={styles.tempo}>{noArIndex === index && !pedido ? <><Relogio valor={pos} /> de {mmss(f.durationSec)}</> : mmss(f.durationSec)}</span>
          {(controla || ed.spotify) && <button type="button" className={styles.fio} disabled={ocupado} onClick={() => (tocando ? (controla ? void pede("parar") : setEmbed(false)) : void pede("tocar"))}>{tocando ? "pausar" : passado && fechou ? "reouvir" : "tocar"}</button>}
          {amigo && marcavel && <OuviDaSala key={ed.album.key} index={index} total={tracks.length} ouvidas={ouvidas} hoje={passado ? ed.depois?.hoje ?? [] : null}
            onOuvir={(faixas, marcada) => onOuvir(ed.album.key, faixas, marcada)} onProxima={() => { if (!embed && index < tracks.length - 1) setEscolhida(index + 1); }} />}
          <button type="button" className={styles.fio} onClick={() => (aberto ? setAberto(false) : abrir())} aria-expanded={aberto}>{aberto ? "fechar o encarte" : "abrir o encarte"}</button>
          <button type="button" className={styles.fioParado} disabled={aberto} onClick={() => setVirada((v) => !v)}>{virada ? "ver a frente" : "virar a capa"}</button>
          <button type="button" className={styles.fio} onClick={() => setCaderno((c) => !c)} aria-expanded={caderno}>{caderno ? "fechar o caderno" : "abrir o caderno"}</button>
          {aviso && <span className={styles.aviso} role="status">{aviso}{ed.spotify && <> · <a href={ed.spotify.url} target="_blank" rel="noreferrer">abrir no Spotify</a></>}</span>}
          {!ed.spotify && !visita && <a className={styles.fio} href={buscaNoSpotify(ed.album.title, ed.album.artist)} target="_blank" rel="noreferrer">procurar no Spotify</a>}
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
        {bilhete !== null && tracks[bilhete] && (
          <motion.div key={`bilhete-${bilhete}`} className={styles.bilheteLugar} initial={{ y: 40, opacity: 0, rotate: -4 }} animate={{ y: 0, opacity: 1, rotate: 1.5 }} exit={{ y: 30, opacity: 0, rotate: 4 }} transition={MOLA}>
            <Bilhete n={bilhete} nome={tracks[bilhete].name} marcada={favs.has(bilhete)} nota={favs.get(bilhete) ?? null}
              onGuardar={(nota) => marcar(bilhete, true, nota)} onTirar={() => { void marcar(bilhete, false, null); setBilhete(null); }} onFechar={() => setBilhete(null)} />
          </motion.div>
        )}
        {caderno && (
          <motion.div key="caderno" className={styles.cadernoLugar} initial={{ y: 60, opacity: 0, rotate: 2 }} animate={{ y: 0, opacity: 1, rotate: -1 }} exit={{ y: 60, opacity: 0 }} transition={MOLA}>
            <Caderno ed={ed} fechou={fechou} onAvaliar={onAvaliar} soVer={visita} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * O "ouvi" do amigo, na sala: a faixa da vez e o que falta do disco. Num disco
 * que já passou (`hoje` são as faixas marcadas hoje), a marca é uma volta de
 * hoje; o que tinha faltado no dia dele completa o disco.
 */
function OuviDaSala({ index, total, ouvidas, hoje, onOuvir, onProxima }: {
  index: number; total: number; ouvidas: Set<number>; hoje: number[] | null; onOuvir: (faixas: number[], marcada: boolean) => Promise<boolean>; onProxima: () => void;
}) {
  const [indo, setIndo] = useState(false), [falhou, setFalhou] = useState(false);
  const deHoje = useMemo(() => (hoje ? new Set(hoje) : ouvidas), [hoje, ouvidas]);
  const marcada = deHoje.has(index), todas = Array.from({ length: total }, (_, i) => i);
  // o disco já inteiro se reouve inteiro; pela metade, só o que falta
  const faltam = todas.filter((i) => !ouvidas.has(i)), alvo = faltam.length ? faltam : todas.filter((i) => !deHoje.has(i));
  const manda = async (faixas: number[], marca: boolean, segue: boolean) => {
    setIndo(true); setFalhou(false);
    const ok = await onOuvir(faixas, marca);
    setIndo(false); setFalhou(!ok);
    if (ok && segue) onProxima();
  };
  return (
    <>
      <button type="button" className={styles.fio} aria-pressed={marcada} disabled={indo} onClick={() => void manda([index], !marcada, !marcada)}>
        {marcada ? (hoje ? "✓ ouvi hoje" : "✓ ouvi essa") : hoje && ouvidas.has(index) ? "reouvi essa hoje" : "ouvi essa"}
      </button>
      {alvo.length > 0 && <button type="button" className={styles.fio} disabled={indo} onClick={() => void manda(alvo, true, false)}>
        {!faltam.length ? "reouvi inteiro hoje" : faltam.length === total ? "ouvi inteiro" : "ouvi o resto"}
      </button>}
      {falhou && <span className={styles.aviso} role="alert">não deu pra marcar agora</span>}
    </>
  );
}

/** O lado de dentro do encarte do Arcadium: as faixas por lado, a nota da que toca e a ficha. */
function PapelEncarte({ ed, tracks, index, ouvidas, notas, tres, favs, onIr, onEstrela }: {
  ed: Edicao; tracks: ClassicTrack[]; index: number; ouvidas: Set<number>; notas: Map<number, string>; tres: Map<number, string>;
  favs: Map<number, string | null>; onIr: (i: number) => void; onEstrela: (i: number) => void;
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
                  <span className={styles.papelNome}>{favs.has(i) && <i className={styles.papelFav} aria-label="favorita">★</i>}{fx.name}{ao && <Sublinha />}</span>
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
            <h5>{f?.name}<Estrela marcada={favs.has(index)} nome={f?.name ?? ""} onClick={() => onEstrela(index)} papel /></h5>
            {favs.get(index) && <p className={styles.papelLapis}>{favs.get(index)}</p>}
            <p className={styles.tinta}>{notas.get(index) ? <Tinta texto={notas.get(index) ?? ""} passo={0.04} /> : ed.album.why}</p>
            {tres.get(index) && <p className={styles.papelTres}>Uma das três que fizeram o disco, {tres.get(index)?.replace(/\.$/, "")}.</p>}
          </motion.div>
        </AnimatePresence>
      </div>
      <dl className={styles.papelFicha}>
        <div><dt>Gênero</dt><dd>{ed.album.genre}</dd></div>
        {ed.originais && <div><dt>Edição</dt><dd>{ed.originais.edicao}</dd></div>}
        {linhasDaFicha(ed.creditos).slice(0, 2).map(([dt, dd]) => <div key={dt}><dt>{dt}</dt><dd>{dd}</dd></div>)}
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
function LinhaFina({ tracks, total, inicio, decorrido, ouvidas, tres, favs, index, onIr }: {
  tracks: ClassicTrack[]; total: number; inicio: number[]; decorrido: MotionValue<number>; ouvidas: Set<number>; tres: Map<number, string>;
  favs: Map<number, string | null>; index: number; onIr: (i: number) => void;
}) {
  const enche = useTransform(decorrido, (v) => v / Math.max(1, total));
  return (
    <div className={styles.linha}>
      <motion.i className={styles.linhaEnche} style={{ scaleX: enche }} />
      {tracks.map((fx, i) => (
        <button key={`${i}${fx.name}`} type="button" style={{ left: `${(inicio[i] / Math.max(1, total)) * 100}%` }} className={styles.marca}
          data-tres={tres.has(i) || undefined} data-ok={ouvidas.has(i) || undefined} data-ao={i === index || undefined} data-fav={favs.has(i) || undefined}
          onClick={() => onIr(i)} aria-label={`${dois(i + 1)} ${fx.name}${favs.has(i) ? ", favorita" : ""}`} title={`${dois(i + 1)} ${fx.name}`} />
      ))}
    </div>
  );
}

/** A estrela da faixa: vazada, um traço de lápis; marcada, cheia com a sombra amarela de registro. */
function Estrela({ marcada, nome, onClick, papel = false }: { marcada: boolean; nome: string; onClick: () => void; papel?: boolean }) {
  return (
    <motion.button type="button" className={styles.estrelaFaixa} data-papel={papel || undefined} data-on={marcada || undefined} onClick={(e) => { e.stopPropagation(); onClick(); }}
      aria-label={marcada ? `${nome}: favorita, abrir a anotação` : `marcar ${nome} como favorita`} aria-pressed={marcada}
      whileHover={{ y: -2, rotate: -12, scale: 1.08 }} whileTap={{ scale: 0.78, rotate: 8 }} transition={MOLA}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={marcada ? "on" : "off"} initial={{ scale: 0.4, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ type: "spring", stiffness: 520, damping: 18 }}>
          {marcada ? "★" : "☆"}
        </motion.span>
      </AnimatePresence>
    </motion.button>
  );
}

/** O bilhete a lápis: a anotação da faixa favorita, se quiser; guardar sem nada também vale. */
function Bilhete({ n, nome, marcada, nota, onGuardar, onTirar, onFechar }: {
  n: number; nome: string; marcada: boolean; nota: string | null; onGuardar: (nota: string | null) => Promise<boolean>; onTirar: () => void; onFechar: () => void;
}) {
  const [texto, setTexto] = useState(nota ?? "");
  const [estado, setEstado] = useState<"" | "guardando" | "falhou">("");
  const mudou = texto.trim() !== (nota ?? "");
  const guardar = async () => {
    if (!mudou) return onFechar();
    setEstado("guardando");
    if (await onGuardar(texto.trim() || null)) onFechar(); else setEstado("falhou");
  };
  return (
    <section className={styles.bilhete} style={{ backgroundImage: grao(0.9, 0.24, 11) }} aria-label={`Anotação de ${nome}`}
      onKeyDown={(e) => { if (e.key === "Escape") onFechar(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void guardar(); }}>
      <p className={styles.bilheteCab}><span>★ {dois(n + 1)}</span>{nome}</p>
      <textarea className={styles.bilheteTexto} autoFocus rows={3} value={texto} maxLength={FAVORITA_NOTA_MAX} onChange={(e) => { setTexto(e.target.value); setEstado(""); }}
        placeholder="se quiser, umas linhas a lápis: o que pegou nessa faixa" aria-label={`Tua anotação sobre ${nome}`} />
      <div className={styles.bilhetePe}>
        <button type="button" className={styles.fioTinta} disabled={estado === "guardando" || !marcada} onClick={() => void guardar()}>{estado === "guardando" ? "guardando…" : mudou ? "guardar a anotação" : "pronto"}</button>
        <button type="button" className={styles.bilheteTirar} onClick={onTirar}>tirar das favoritas</button>
        <span role="status">{estado === "falhou" ? "não deu pra guardar agora" : `${texto.length}/${FAVORITA_NOTA_MAX}`}</span>
      </div>
    </section>
  );
}

/** O caderno: a nota em estrelas e a crítica, que vão pro jornal; com o disco fechado, o carimbo. */
/** `soVer`: na visita, a crítica do dono aparece, mas estrelas e texto não mudam. */
function Caderno({ ed, fechou, onAvaliar, soVer = false }: { ed: Edicao; fechou: boolean; onAvaliar: SalvaCritica; soVer?: boolean }) {
  const r = useRascunho(ed.album.key, ed.review, onAvaliar), [mira, setMira] = useState(0);
  const ver = mira || r.nota || 0, favoritas = ed.favoritas.flatMap((f) => ed.edition?.tracks[f.i]?.name ?? []);
  return (
    <section className={styles.caderno} style={{ backgroundImage: grao(0.9, 0.22) }} aria-label="Caderno de anotações">
      <div className={styles.cadernoCab}>
        <b>{r.volta ? "Crítica desta volta" : "Crítica do leitor"}</b>
        <div className={styles.estrelas} onPointerLeave={() => setMira(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <motion.button key={n} type="button" disabled={soVer} data-on={n <= ver || undefined} aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`} aria-pressed={r.nota === n}
              onPointerEnter={() => setMira(n)} onClick={() => { r.setNota(r.nota === n ? null : n); setMira(0); }} whileHover={{ y: -3, rotate: -10 }} whileTap={{ scale: 0.8 }} transition={MOLA}>★</motion.button>
          ))}
          <span>{ver ? NOTAS[ver - 1] : soVer ? "sem estrela" : "estrela, só se quiser"}</span>
        </div>
      </div>
      <textarea className={styles.pautado} rows={3} value={r.texto} maxLength={REVIEW_MAX_CHARS} onChange={(e) => r.setTexto(e.target.value)} placeholder={soVer ? "" : "o que o disco te disse até aqui"} aria-label={soVer ? "A crítica" : "Tua crítica"} readOnly={soVer} />
      {favoritas.length > 0 && <p className={styles.cadernoFavs}>★ {favoritas.join(" · ")}</p>}
      {!soVer && <div className={styles.cadernoSobre}>
        <div role="group" aria-label="Tu já conhecia o disco?">{FAMILIARIDADES.map((f) => <button key={f} type="button" className={styles.fioTinta} aria-pressed={r.familiaridade === f} onClick={() => r.setFamiliaridade(r.familiaridade === f ? null : f)}>{FAMILIARIDADE_LABEL[f]}</button>)}</div>
        <input type="text" value={r.contexto} maxLength={CONTEXTO_MAX_CHARS} onChange={(e) => r.setContexto(e.target.value)} placeholder="onde e como ouviu" aria-label="Onde e como tu ouviu" />
      </div>}
      {!soVer && <div className={styles.cadernoPe}>
        <button type="button" className={styles.fioTinta} disabled={r.vazia || !r.mudou || r.estado === "salvando"} onClick={() => void r.salvar()}>
          {r.estado === "salvando" ? "guardando…" : ed.review && !r.volta ? "guardar a correção" : "guardar no jornal"}
        </button>
        {ed.review?.revisavel && (r.volta
          ? <button type="button" className={styles.fioTinta} onClick={r.restaurar}>deixar pra lá</button>
          : <button type="button" className={styles.fioTinta} onClick={r.comecarVolta}>nova crítica desta volta</button>)}
        <span role="status">{r.estado === "salvo" ? "guardada na tua estante" : r.estado === "falhou" ? "não deu pra guardar agora" : r.volta ? "a de antes fica guardada" : ""}</span>
      </div>}
      {fechou && (
        <div className={styles.cadernoFechou}>
          <Carimbo texto="fechado" sub={`edição de ${curta(ed.dayKey)}`} giro={-6} tam={0.62} gotas={false} />
        </div>
      )}
    </section>
  );
}
