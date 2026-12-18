"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion, useAnimationControls, useMotionValue } from "framer-motion";
import { coverProxyUrl } from "@/lib/cover";
import { readTint } from "@/lib/cover-tint";
import { privateFetch } from "@/lib/http/private-fetch";
import type { AlbumState, ClassicMonth, ClassicsView } from "@/modules/classics/application/classics-service";
import { CLASSIC_GENRES, COLLECTION_SHELVES, GENRE_LABEL, SHELF_LABEL, type ClassicGenre, type CollectionShelf } from "@/modules/classics/domain/catalog";
import { seloDoLado } from "@/modules/classics/domain/edicoes-originais";
import { PenLayer } from "@/components/amigo/fala";
import { band, circle, seeded } from "@/components/amigo/gestures";
import { textLines } from "@/components/amigo/measure";
import type { TraceGesture } from "@/components/amigo/trace";
import { usePen, type PenDrawing, type PenNote } from "@/components/amigo/use-pen";
import { roda, uniao, type Rect } from "./tracos";
import { Conta } from "./conta";
import { FotoDoDia, capaTipografica, carrega, cenaParada, folhaDe, imprime, pinta, tintaDe, type Fonte } from "./foto";
import { previsaoDoDia } from "@/modules/classics/domain/previsao";
import { Ceu } from "./ceu";
import { useNoAr } from "./no-spotify";
import { Boletim } from "./boletim";
import { CapaEstudio } from "./capa-estudio";
import { CartaoMes, MESES, chaveDoMes, estadoTexto, type Navega } from "./cartao-mes";
import { Carimbo, Contracapa, Filtros, MOLA, Roda, VersoReal } from "./kit";
import { PortaSala } from "./porta-sala";
import { entregaNaPorta } from "./chegada";
import { preparaEstante } from "./previa-estante";
import { Visor } from "./visor";
import styles from "./jornal.module.css";
import { useAmigo, useVisita } from "@/components/layout/visita";
import { useRouter } from "next/navigation";
import { Guia } from "./guia";

const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const dois = (n: number) => String(n).padStart(2, "0");
/** O título dos destaques: três na maioria dos discos, menos quando o disco tem uma ou duas faixas. */
const naoPerde = (n: number) => (n === 1 ? "A que tu não pode perder" : n === 2 ? "As duas que tu não pode perder" : "As três que tu não pode perder");
/** Depois que o disco fecha, as que não dava pra perder já foram ouvidas: o título conta isso. */
const fizeram = (n: number) => (n === 1 ? "A que fez o disco" : n === 2 ? "As duas que fizeram o disco" : "As três que fizeram o disco");
const reduzido = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const familia = () => (typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily : "sans-serif");

/** A aba dos clássicos: busca o jornal do dia uma vez, a cada entrada na aba ou recarga da página; sem ficar perguntando de novo. */
export function Jornal() {
  // o amigo convidado: sem cadernos escolhidos, a primeira coisa é o guia de entrada
  const amigo = useAmigo();
  const router = useRouter();
  const [guia, setGuia] = useState<"entrada" | "trocar" | null>(amigo && !amigo.cadernos.length ? "entrada" : null);
  const [view, setView] = useState<ClassicsView | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // a folha guardada neste aparelho está na tela enquanto a de agora não chega
  const [doCache, setDoCache] = useState(false);

  // a última folha do dia, guardada: volta pra aba e ela já está ali; a rotativa fica pra primeira do dia
  useEffect(() => {
    const guardada = lerFolha(amigo !== null);
    if (guardada) { setView((atual) => atual ?? guardada); setDoCache(true); }
  }, [amigo]);

  const carregar = useCallback(async (init?: RequestInit) => {
    try {
      const response = await privateFetch("/api/classics", { cache: "no-store", ...init });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload) throw new Error(payload?.error ?? "O jornal não saiu agora.");
      setView(payload as ClassicsView); setErro(null); setDoCache(false);
      guardarFolha(payload as ClassicsView, amigo !== null);
      return true;
    } catch (error) { setErro((error as Error).message); return false; }
  }, [amigo]);

  // uma vez por entrada na aba; se a primeira não vem (rede, servidor acordando), tenta mais duas, com respiro crescente
  // o amigo no guia de entrada ainda não tem jornal: o primeiro sai quando ele escolher os cadernos
  const esperandoGuia = guia === "entrada";
  useEffect(() => {
    if (esperandoGuia) return;
    let alive = true, timer = 0;
    const tenta = async (vez: number) => { if (!(await carregar()) && alive && vez < 3) timer = window.setTimeout(() => void tenta(vez + 1), 2_000 * vez); };
    void tenta(1);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [carregar, esperandoGuia]);

  // o "ouvi" do amigo: marca ou desmarca faixas do disco de hoje, e a folha volta contada
  const ouvir = useCallback((faixas: number[], marcada: boolean) =>
    carregar({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "OUVI", faixas, marcada }) }), [carregar]);

  const escolher = useCallback((genre: ClassicGenre) => {
    setView((v) => (v ? { ...v, today: { ...v.today, nextGenre: genre } } : v));
    void carregar({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "GENRE", genre }) });
  }, [carregar]);

  // outro disco hoje: o servidor só troca se o de hoje ainda não começou
  const [sorteando, setSorteando] = useState(false);
  const sortear = useCallback(async () => {
    setSorteando(true);
    await carregar({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "SHUFFLE" }) });
    setSorteando(false);
  }, [carregar]);

  // a 2ª edição: o disco de amanhã puxado pra hoje; o servidor só roda se o de hoje fechou
  const [puxando, setPuxando] = useState(false);
  // qual das edições de hoje está aberta na folha; sem escolha, a mais nova
  const [vendo, setVendo] = useState<number | null>(null);
  const segunda = useCallback(async () => {
    setPuxando(true);
    await carregar({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "SEGUNDA" }) });
    setVendo(null);
    setPuxando(false);
    window.scrollTo({ top: 0, behavior: reduzido() ? "auto" : "smooth" });
  }, [carregar]);

  // a crítica do leitor: nota e comentário pro disco de hoje
  const avaliar = useCallback((albumKey: string, rating: number, comment: string) =>
    carregar({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "REVIEW", albumKey, rating, comment: comment.trim() || null }) }), [carregar]);

  // a edição da noite: escolha de quem lê, lembrada neste aparelho
  const [noite, setNoite] = useState(false);
  useEffect(() => { setNoite(window.localStorage.getItem(EDICAO_KEY) === "noite"); }, []);
  const virarEdicao = useCallback(() => {
    setNoite((atual) => { window.localStorage.setItem(EDICAO_KEY, atual ? "dia" : "noite"); return !atual; });
  }, []);

  // o calendário em outro mês: buscado quando o leitor volta no tempo; o mês de hoje vem com a folha
  const [mes, setMes] = useState<ClassicMonth | null>(null);
  const [virando, setVirando] = useState(false);
  const [naoVirou, setNaoVirou] = useState<string | null>(null);
  // o mês que o leitor pediu por último: resposta de um pedido anterior chega tarde e não vale mais
  const mesPedido = useRef("");
  const irMes = useCallback(async (chave: string) => {
    setNaoVirou(null);
    if (!view || chave === view.month.hoje.slice(0, 7)) { mesPedido.current = ""; setMes(null); setVirando(false); return; }
    mesPedido.current = chave; setVirando(true);
    try {
      const response = await privateFetch(`/api/classics?mes=${chave}`, { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      if (mesPedido.current !== chave) return;
      if (response.ok && payload?.month) setMes(payload.month as ClassicMonth);
      else setNaoVirou(chave);
    } catch { if (mesPedido.current === chave) setNaoVirou(chave); }
    finally { if (mesPedido.current === chave) setVirando(false); }
  }, [view]);

  // uma edição que passou, aberta pelo calendário ou pela pilha: a folha daquele dia, só pra ler
  const [antiga, setAntiga] = useState<{ dayKey: string; edicoes: Array<ClassicsView["today"]>; slot: number } | null>(null);
  const [abrindo, setAbrindo] = useState<string | null>(null);
  const [naoAbriu, setNaoAbriu] = useState<string | null>(null);
  // cada pedido de edição tem o seu número: só a resposta do último clique abre a folha
  const pedido = useRef(0);
  const topo = () => window.scrollTo({ top: 0, behavior: reduzido() ? "auto" : "smooth" });
  const voltarHoje = useCallback(() => {
    pedido.current++; mesPedido.current = "";
    setAntiga(null); setAbrindo(null); setNaoAbriu(null); setNaoVirou(null); setMes(null); setVirando(false); topo();
  }, []);
  const abrir = useCallback(async (dayKey: string, slot?: number) => {
    if (!view) return;
    setNaoAbriu(null);
    if (dayKey >= view.month.hoje) {
      // hoje é a folha de sempre: com a pilha, dá pra escolher qual das duas edições
      pedido.current++; setAbrindo(null);
      if (slot !== undefined && view.outra) setVendo(slot);
      if (antiga) { setAntiga(null); topo(); }
      return;
    }
    if (antiga?.dayKey === dayKey) { pedido.current++; setAbrindo(null); if (slot !== undefined) setAntiga({ ...antiga, slot }); topo(); return; }
    const este = ++pedido.current; setAbrindo(dayKey);
    try {
      const response = await privateFetch(`/api/classics?dia=${dayKey}`, { cache: "no-store" });
      const payload = await response.json().catch(() => null);
      const edicoes = (response.ok ? payload?.edicoes : null) as Array<ClassicsView["today"]> | null;
      if (pedido.current !== este) return;
      if (!edicoes?.length) { setNaoAbriu(dayKey); return; }
      // pelo calendário, abre no disco do quadradinho, a 1ª; a 2ª fica na aba
      setAntiga({ dayKey, edicoes, slot: slot ?? edicoes[0].slot });
      // aberta pela pilha, uma edição do mês passado leva o calendário junto
      if (dayKey.slice(0, 7) !== chaveDoMes(mes ?? view.month)) void irMes(dayKey.slice(0, 7));
      topo();
    } catch { if (pedido.current === este) setNaoAbriu(dayKey); }
    finally { if (pedido.current === este) setAbrindo(null); }
  }, [view, antiga, mes, irMes]);

  // a folha mostra a edição escolhida; a outra fica nas abas e na pilha
  const mostrada = useMemo(() => {
    if (!view) return null;
    const month = mes ?? view.month;
    if (antiga) {
      const aberta = antiga.edicoes.find((e) => e.slot === antiga.slot) ?? antiga.edicoes[0];
      return { ...view, month, today: aberta, outra: antiga.edicoes.find((e) => e.slot !== aberta.slot) ?? null };
    }
    return view.outra && vendo === view.outra.slot ? { ...view, month, today: view.outra, outra: view.today } : { ...view, month };
  }, [view, vendo, mes, antiga]);
  const ver = useCallback((slot: number) => {
    if (antiga) setAntiga({ ...antiga, slot }); else setVendo(slot);
    document.getElementById("classicos-edicoes")?.scrollIntoView({ block: "nearest", behavior: reduzido() ? "auto" : "smooth" });
  }, [antiga]);

  // uma faixa terminou no Spotify: a folha lê de novo pra contar ela
  const recarregar = useCallback(() => { void carregar(); }, [carregar]);

  if (amigo && guia) return <Guia dono={amigo.dono} primeiraVez={guia === "entrada"} onFechar={guia === "trocar" ? () => setGuia(null) : undefined}
    onPronto={() => { setGuia(null); setView(null); void carregar(); router.refresh(); topo(); }} />;
  if (!mostrada) return <Rotativa erro={erro} noite={noite} />;
  const leitura = antiga !== null;
  // uma folha por edição: trocar de disco reimprime a página, sem herdar a festa da tacada da outra
  return <Folha key={`${leitura ? "arq" : "hoje"}-${mostrada.today.dayKey}-${mostrada.today.slot}`} view={mostrada} leitura={leitura} onVer={ver} semSinal={!leitura && (erro !== null || mostrada.liveDown)} atualizando={!leitura && doCache && erro === null} onGenre={escolher} noite={noite} onEdicao={virarEdicao} onSortear={sortear} sorteando={sorteando} onSegunda={segunda} puxando={puxando} onAvaliar={avaliar} onRecarregar={recarregar}
    onOuvi={amigo ? ouvir : undefined} onCadernos={amigo ? () => { setGuia("trocar"); topo(); } : undefined}
    cal={{ onAbrir: (dayKey, slot) => void abrir(dayKey, slot), onMes: (chave) => void irMes(chave), onHoje: voltarHoje, abrindo, virando, naoAbriu, naoVirou }} />;
}


const EDICAO_KEY = "arcadium:classicos:edicao";
const FOLHA_KEY = "arcadium:classicos:folha";
/** O dia de hoje neste aparelho, AAAA-MM-DD. */
const hojeAqui = () => new Date().toLocaleDateString("en-CA");

/** A folha guardada, se ainda é a de hoje: de outro dia, mostrar seria mentir a manchete. */
/** A folha do amigo guarda noutra gaveta: no mesmo aparelho, um não vê, nem por um instante, o jornal do outro. */
const gaveta = (amigo: boolean) => (amigo ? `${FOLHA_KEY}:amigo` : FOLHA_KEY);
function lerFolha(amigo: boolean): ClassicsView | null {
  try {
    const guardada = JSON.parse(window.localStorage.getItem(gaveta(amigo)) ?? "null") as ClassicsView | null;
    return guardada?.month?.hoje === hojeAqui() && guardada.today?.dayKey ? guardada : null;
  } catch { return null; }
}
function guardarFolha(view: ClassicsView, amigo: boolean) {
  try { window.localStorage.setItem(gaveta(amigo), JSON.stringify(view)); } catch { /* aparelho sem espaço: só não guarda */ }
}

/** Enquanto o jornal não chega: a folha passa pelo rolo, sai impressa e cai pra dar lugar à próxima. */
function Rotativa({ erro, noite }: { erro: string | null; noite: boolean }) {
  return (
    <div className={styles.rotativa} data-noite={noite || undefined} data-parou={erro ? true : undefined} role="status">
      <div className={styles.maquina} aria-hidden="true">
        <div className={styles.rolo} />
        <div className={styles.saida}>
          <div className={styles.prova}>
            <b>O Clássico</b>
            <i className={styles.pDupla} />
            <i className={styles.pChapeu} />
            <i className={styles.pManchete} style={{ width: "94%" }} />
            <i className={styles.pManchete} style={{ width: "58%" }} />
            <div className={styles.pCorpo}>
              <i className={styles.pFoto} />
              <div>{[100, 92, 97, 70, 100, 88, 54].map((w, k) => <i key={k} style={{ width: `${w}%` }} />)}</div>
            </div>
          </div>
        </div>
      </div>
      <p className={styles.caps}>{erro ?? "rodando a edição de hoje"}</p>
    </div>
  );
}

/** A previsão da orelha: frases do estilo do disco, uma de cada vez, trocando sozinhas. */
const PREVISAO_MS = 7_000;
function usePrevisao(view: ClassicsView) {
  const { progress, dayKey, album } = view.today;
  const frases = useMemo(() => previsaoDoDia(album.genreKey, dayKey, { tacada: progress.tacada, quebras: progress.breaks.length, intervalos: progress.intervalos?.length ?? 0 }),
    [album.genreKey, dayKey, progress.tacada, progress.breaks.length, progress.intervalos?.length]);
  const [i, setI] = useState(0);
  useEffect(() => { setI(0); }, [frases]);
  useEffect(() => {
    if (frases.length < 2) return;
    // com movimento reduzido, troca mais devagar e sem animação
    const timer = window.setInterval(() => setI((atual) => (atual + 1) % frases.length), reduzido() ? PREVISAO_MS * 2 : PREVISAO_MS);
    return () => window.clearInterval(timer);
  }, [frases]);
  return { frase: frases[i % frases.length], i };
}

const frac = (s: AlbumState) => (s === "tacada" || s === "inteiro" ? 1 : s ? s.heard / Math.max(1, s.total) : 0);

/** A folha: a edição de hoje, ou uma que passou (`leitura`), com o mesmo papel e sem o que só vale pra hoje. */
function Folha({ view, leitura, cal, onVer, semSinal, atualizando, onGenre, noite, onEdicao, onSortear, sorteando, onSegunda, puxando, onAvaliar, onRecarregar, onOuvi, onCadernos }: { view: ClassicsView; leitura: boolean; cal: Navega; onVer: (slot: number) => void; semSinal: boolean; atualizando: boolean; onGenre: (genre: ClassicGenre) => void; noite: boolean; onEdicao: () => void; onSortear: () => void; sorteando: boolean; onSegunda: () => void; puxando: boolean; onAvaliar: (albumKey: string, rating: number, comment: string) => Promise<boolean>; onRecarregar: () => void; onOuvi?: (faixas: number[], marcada: boolean) => Promise<boolean>; onCadernos?: () => void }) {
  const { today } = view;
  // na visita a folha é só de ler: sem sortear, puxar a 2ª edição, escolher o caderno ou dar nota
  const visita = useVisita() !== null;
  const tracks = useMemo(() => today.edition?.tracks ?? [], [today.edition]);
  const total = useMemo(() => tracks.reduce((s, t) => s + t.durationSec, 0), [tracks]);
  const heardSet = useMemo(() => new Set(today.progress.heard), [today.progress.heard]);
  // com o Spotify contando, o que toca vem de lá a cada 20 s, com a posição; sem ele, o que veio com a folha
  const [cutucada, setCutucada] = useState(0);
  const noAr = useNoAr(!leitura && view.spotify === "conta" && today.spotify !== null, today.dayKey, today.slot, onRecarregar, cutucada);
  const playingIndex = noAr !== undefined ? noAr?.index ?? -1 : today.playing?.index ?? -1;
  // desde quando a faixa no ar começou, pela posição que o Spotify deu; sem posição, desde que a gente viu
  const desdeNoAr = noAr ? noAr.lidoEm - noAr.progressMs : noAr === undefined && today.playing?.progressMs != null ? Date.parse(view.updatedAt) - today.playing.progressMs : null;

  const folhaRef = useRef<HTMLElement>(null);
  const [tint, setTint] = useState<string | null>(null);
  const papel = folhaDe(tint, noite);

  // ── a capa: pelo proxy, com a cor dela no papel e no selo do vinil; a foto do cartão de mandar sai dela ──
  const capa = coverProxyUrl(today.edition?.artworkUrl);
  const fotoRef = useRef<FotoDoDia | null>(null);
  useEffect(() => {
    let alive = true;
    const fam = familia();
    fotoRef.current = new FotoDoDia(capaTipografica(today.album.title, today.album.artist, today.album.year, fam), null, today.album.title, fam);
    setTint(null);
    void carrega(capa).then((image) => {
      if (!alive || !image) return;
      const t = readTint(image);
      fotoRef.current = new FotoDoDia(image as Fonte, t, today.album.title, fam);
      setTint(t);
    });
    return () => { alive = false; };
  }, [today.album.title, today.album.artist, today.album.year, capa]);

  // ── o que está no ar: desde quando a gente viu, pra estimar a posição ──
  // o relógio de cada quadro lê daqui: o laço de animação nasce uma vez e não pode ficar com o jornal da primeira leitura
  const tocando = useRef<{ index: number; desde: number }>({ index: -1, desde: 0 });
  if (tocando.current.index !== playingIndex || (desdeNoAr !== null && Math.abs(tocando.current.desde - desdeNoAr) > 1_500)) tocando.current = { index: playingIndex, desde: desdeNoAr ?? Date.now() };
  const agora = useRef({ tracks, heardSec: today.progress.heardSec, heardSet });
  agora.current = { tracks, heardSec: today.progress.heardSec, heardSet };
  const posDe = () => { const { index, desde } = tocando.current, t = agora.current.tracks[index]; if (index < 0 || !t) return 0; return Math.min(0.97, (Date.now() - desde) / 1000 / t.durationSec); };
  const feitoSeg = () => { const { index } = tocando.current, a = agora.current; return a.heardSec + (index >= 0 && !a.heardSet.has(index) ? posDe() * (a.tracks[index]?.durationSec ?? 0) : 0); };

  // ── a manchete: só as palavras que mudam se mexem; a caneta grifa depois ──
  const mancheteRef = useRef<HTMLHeadingElement>(null), leadRef = useRef<HTMLElement>(null), capaRef = useRef<HTMLDivElement>(null);
  const palAntes = useRef<string[]>([]);
  const h = today.headline.h, extra = today.headline.extra;
  useLayoutEffect(() => {
    const m = mancheteRef.current; if (!m) return;
    const ps = [...m.querySelectorAll<HTMLElement>("[data-p]")], novas = ps.filter((s, j) => s.textContent !== palAntes.current[j]);
    palAntes.current = ps.map((s) => s.textContent ?? "");
    if (!reduzido()) novas.forEach((s, j) => s.animate([{ opacity: 0, transform: "translateY(.4em) rotate(3deg)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: j * 55, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
  }, [h]);

  // ── o fechamento: o carimbo bate e a folha sente o golpe, só quando fecha com a página aberta ──
  const fechou = today.progress.complete;
  const folhaCtl = useAnimationControls();
  const fechouAgora = useRef(false), tinhaFechado = useRef(fechou);
  if (fechou && !tinhaFechado.current) fechouAgora.current = true;
  tinhaFechado.current = fechou;
  const bate = useCallback(() => {
    if (!fechouAgora.current || reduzido()) return;
    fechouAgora.current = false;
    void folhaCtl.start({ x: [0, -7, 6, -3, 1, 0], y: [0, 3, -2, 1, 0], rotate: [0, -0.25, 0.18, 0], transition: { type: "spring", stiffness: 520, damping: 14, duration: 0.42 } });
  }, [folhaCtl]);

  // ── a comemoração: só quando a tacada acontece com a página aberta ──
  const tinhaTacada = useRef(today.progress.tacada);
  useEffect(() => {
    const agoraT = today.progress.tacada, antes = tinhaTacada.current; tinhaTacada.current = agoraT;
    if (!agoraT || antes || reduzido()) return;
    const folha = folhaRef.current, f = capaRef.current; if (!folha || !f) return;
    const r = f.getBoundingClientRect(), b = folha.getBoundingClientRect(), cx = r.left - b.left + r.width * 0.42, cy = r.top - b.top + r.height * 0.5;
    for (let k = 0; k < 46; k++) {
      const d = document.createElement("i"), s = 4 + Math.random() * 10; d.className = styles.ponto;
      d.style.cssText = `left:${cx}px;top:${cy}px;width:${s}px;height:${s}px;background:${k % 4 ? "var(--preto)" : "#f3d31b"}`;
      folha.appendChild(d);
      const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 280;
      d.animate([{ transform: "translate(-50%,-50%) scale(.4)", opacity: 1 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * v).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * v * 0.7 - 70).toFixed(0)}px)) scale(1)`, opacity: 1, offset: 0.5 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * v * 1.25).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * v * 0.7 + 160).toFixed(0)}px)) scale(.3)`, opacity: 0 }],
        { duration: 1300 + Math.random() * 600, delay: Math.random() * 140, easing: "cubic-bezier(.2,.7,.4,1)", fill: "backwards" }).onfinish = () => d.remove();
    }
  }, [today.progress.tacada]);

  // ── o boletim: a faixa que a matéria cita abre lá e ganha a roda; longe da vista, a bolha conta ──
  // a faixa que falta: tocar no Spotify começa dela
  const proxima = today.progress.complete || !today.progress.heard.length ? 0 : Math.max(0, tracks.findIndex((_, i) => i > today.progress.last && !heardSet.has(i)) >= 0 ? tracks.findIndex((_, i) => i > today.progress.last && !heardSet.has(i)) : tracks.findIndex((_, i) => !heardSet.has(i)));
  const notas = useMemo(() => new Map((today.story?.notas ?? []).map((n) => [n.faixa - 1, n.nota])), [today.story]);
  const tres = useMemo(() => new Set((today.story?.tres ?? []).map((t) => t.faixa - 1)), [today.story]);
  const [bolha, setBolha] = useState<{ i: number; left: number; top: number } | null>(null);
  const bolhaT = useRef(0);
  const [citando, setCitando] = useState<{ i: number; el: HTMLElement } | null>(null);
  const cita = useCallback((i: number, botao: HTMLElement) => {
    window.clearTimeout(bolhaT.current); setBolha(null); setCitando({ i, el: botao });
    bolhaT.current = window.setTimeout(() => {
      const alvo = folhaRef.current?.querySelector(`[data-faixa="${i}"]`)?.getBoundingClientRect(), br = botao.getBoundingClientRect();
      const perto = Boolean(alvo && alvo.top >= 0 && alvo.bottom <= window.innerHeight && Math.abs(alvo.top - br.top) < 640 && alvo.left > br.right);
      if (!perto && folhaRef.current) { const fol = folhaRef.current.getBoundingClientRect(); setBolha({ i, left: Math.max(8, Math.min(fol.width - 270, br.left - fol.left)), top: br.bottom - fol.top + 10 }); }
      bolhaT.current = window.setTimeout(() => { setCitando(null); setBolha(null); }, 5200);
    }, reduzido() ? 0 : 420);
  }, []);
  useEffect(() => () => window.clearTimeout(bolhaT.current), []);

  // ── a caneta do app, pela regra 2: o que segue texto mede as linhas do próprio texto ──
  // (o que contorna caixa, o placar, o dia, a capa, a lombada e a faixa citada, mora dentro dela: kit/Roda)
  const [estante, setEstante] = useState(0);
  const draw = useCallback((origin: DOMRect): PenDrawing | null => {
    const gestures: TraceGesture[] = [], notes: PenNote[] = [], m = mancheteRef.current;
    if (m) {
      [...m.querySelectorAll<HTMLElement>("mark")].forEach((mark, k) => {
        const { lines, size } = textLines(mark, origin);
        if (lines.length) { const { strokes, width } = band(lines, size); gestures.push({ id: `grifo:${k}`, layer: "under", strokes, width, cap: "butt" }); }
      });
      if (extra) {
        // o círculo da manchete segue as linhas dela, não a caixa: a manchete grande quebra em duas
        const { lines } = textLines(m, origin);
        if (lines.length) {
          const left = Math.min(...lines.map((l) => l.left)), top = Math.min(...lines.map((l) => l.capTop)), right = Math.max(...lines.map((l) => l.right)), bottom = Math.max(...lines.map((l) => l.baseline));
          const caixa = { left, top, width: right - left, height: bottom - top };
          gestures.push({ id: "roda", layer: "over", strokes: [circle(caixa, `roda:${today.dayKey}`, 18)], width: 4, cap: "round" });
          notes.push({ id: "extra", gesture: "roda", text: "extra!", x: caixa.left + caixa.width * 0.86, y: caixa.top - 4, kind: "grito" });
        }
      }
    }
    // a crítica é do leitor: sublinhada à mão, o que a separa do que o jornal imprimiu
    const critica = folhaRef.current?.querySelector<HTMLElement>("[data-critica-texto]");
    if (critica) {
      const { lines, size } = textLines(critica, origin);
      const sobe = seeded(`crit:${today.album.key}`);
      lines.forEach((linha, k) => {
        const y = linha.baseline + size * 0.22;
        gestures.push({ id: `critica:${k}`, layer: "over", strokes: [[{ x: linha.left - 2, y: y + (sobe() - 0.5) * 2 }, { x: (linha.left + linha.right) / 2, y: y + 1 }, { x: linha.right + 4, y: y - 1.5 - sobe() * 2 }]], width: 2, cap: "round" });
      });
    }
    // a faixa citada na matéria: o nome pode quebrar de linha, então a caneta mede as linhas dele
    if (citando?.el.isConnected) {
      const { lines } = textLines(citando.el, origin);
      if (lines.length) {
        const left = Math.min(...lines.map((l) => l.left)), top = Math.min(...lines.map((l) => l.capTop)) - 3, right = Math.max(...lines.map((l) => l.right)), bottom = Math.max(...lines.map((l) => l.baseline)) + 4;
        gestures.push({ id: `cita:${citando.i}`, layer: "over", strokes: [circle({ left, top, width: right - left, height: bottom - top }, `cita:${citando.i}`, 7)], width: 2.4, cap: "round" });
      }
    }
    return { gestures, wave: null, notes };
  }, [extra, citando, today.dayKey, today.album.key]);
  // a manchete nova entra palavra por palavra: a caneta espera ela assentar.
  // A pose muda quando a crítica sai ou a citação troca: só o que mudou é desenhado
  const pen = usePen(folhaRef, draw, `${h}|${extra}|${citando ? citando.i : ""}|${today.review?.comment ?? ""}|${estante}|${noite}`, { first: 700, settle: 520 });
  const sinal = useRef<ArrayLike<number> | null>(null);
  // regra 2: o bloco da manchete (ou da crítica) mudou de tamanho sem a folha mudar: mede de novo
  const remede = pen.measure;
  useEffect(() => {
    const blocos = [mancheteRef.current, folhaRef.current?.querySelector<HTMLElement>("[data-critica-texto]")].filter((b): b is HTMLElement => Boolean(b));
    if (!blocos.length) return;
    let t = 0, primeira = true;
    const ro = new ResizeObserver(() => { if (primeira) { primeira = false; return; } window.clearTimeout(t); t = window.setTimeout(() => remede(true), 160); });
    blocos.forEach((b) => ro.observe(b));
    return () => { ro.disconnect(); window.clearTimeout(t); };
  }, [remede, today.review?.comment]);

  // ── o relógio de cada quadro: minutos do placar, a posição da faixa no ar e o letreiro ──
  const trilhoRef = useRef<HTMLDivElement>(null);
  const letreiroParado = useRef(false);
  const vivoTxtRef = useRef<HTMLSpanElement>(null);
  const pos = useMotionValue(0);
  const [minutos, setMinutos] = useState(Math.floor(today.progress.heardSec / 60));
  const [ouvido, setOuvido] = useState(today.progress.heardSec / Math.max(1, total));
  const quadroDados = useRef({ playingIndex, tracks, total });
  quadroDados.current = { playingIndex, tracks, total };
  useEffect(() => {
    let raf = 0, ultimo = 0, off = 0;
    const passo = (now: number) => {
      const d = quadroDados.current, dt = ultimo ? Math.min(64, now - ultimo) : 16, reduz = reduzido(); ultimo = now;
      const feito = feitoSeg();
      setMinutos((m) => (m === Math.floor(feito / 60) ? m : Math.floor(feito / 60)));
      // a retícula da capa anda em passos de 1%: não vale redesenhar a folha a cada quadro
      setOuvido((q) => { const nq = Math.round((feito / Math.max(1, d.total)) * 100) / 100; return nq === q ? q : nq; });
      const t = d.tracks[d.playingIndex], p = posDe();
      pos.set(t ? p * t.durationSec : 0);
      if (vivoTxtRef.current && t) vivoTxtRef.current.textContent = `No ar: ${dois(d.playingIndex + 1)} ${t.name} · ${mmss(t.durationSec * p)} de ${mmss(t.durationSec)}`;
      const tr = trilhoRef.current;
      if (tr && !reduz && !letreiroParado.current) { const larg = (tr.firstElementChild as HTMLElement | null)?.offsetWidth || 1; off -= dt * 0.055; if (off <= -larg) off += larg; tr.style.transform = `translateX(${off.toFixed(1)}px)`; }
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── cartão de mandar ──
  const dlgRef = useRef<HTMLDialogElement>(null), cartaoRef = useRef<HTMLCanvasElement>(null);
  const mandar = () => {
    const foto = fotoRef.current, dst = cartaoRef.current, dlg = dlgRef.current; if (!foto || !dst || !dlg) return;
    desenhaCartao(dst, view, papel, foto, feitoSeg(), familia());
    dlg.showModal();
    if (!reduzido()) dst.animate([{ transform: "perspective(1000px) rotateY(75deg) scale(.86)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 700, easing: "cubic-bezier(.22,1,.36,1)" });
  };
  const compartilhar = async () => {
    const cv = cartaoRef.current; if (!cv) return;
    const blob = await new Promise<Blob | null>((r) => cv.toBlob(r, "image/png")); if (!blob) return;
    const file = new File([blob], `o-classico-${today.dayKey}.png`, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }).catch(() => {}); return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(file); a.download = file.name; a.click(); URL.revokeObjectURL(a.href);
  };

  // ── a capa vira: o verso real da edição original, ou a contracapa escrita ──
  const [virada, setVirada] = useState(false);
  const originais = today.originais;
  const verso = <VersoReal src={coverProxyUrl(originais?.verso)} alt={`Verso de ${today.album.title}${originais ? `, ${originais.edicao}` : ""}`}
    reserva={<Contracapa titulo={today.album.title} artista={today.album.artist} ano={today.album.year} faixas={tracks}
      ficha={[["Gênero", today.album.genre], ["Faixas", String(tracks.length)], ["Duração", mmss(total)], ["Edição", originais?.edicao ?? today.edition?.albumName ?? today.album.title]]} />} />;
  const rotulo = tint ? `rgb(${tint.split(" ").join(",")})` : "#c9a33a";

  // ── a sala: a tinta sai do botão apertado ──
  const [porta, setPorta] = useState<DOMRect | null>(null);
  const salaHref = leitura ? `/classicos/sala?dia=${today.dayKey}&slot=${today.slot}` : `/classicos/sala${today.slot > 0 ? "?slot=1" : ""}`;
  const entrar = (e: React.MouseEvent<HTMLElement>) => {
    // a folha de hoje vai junto: a sala abre com ela na mão, sem carregar de novo no escuro
    if (!leitura) entregaNaPorta(view);
    setPorta(e.currentTarget.getBoundingClientRect());
  };

  const tempo = usePrevisao(view);
  const vivo = playingIndex >= 0;
  const quebras = today.progress.breaks.length;
  const linhasTicker = leitura ? [
    `Edição de ${today.date}`, `Placar do dia: ${today.progress.heard.length} de ${tracks.length || "?"} faixas`,
    `${quebras} ${quebras === 1 ? "quebra" : "quebras"}`, `${today.album.title}, ${today.album.artist}, ${today.album.year}`,
  ] : [
    vivo ? "" : today.progress.complete ? `${today.album.title} terminou` : "",
    `Placar do dia: ${today.progress.heard.length} de ${tracks.length || "?"} faixas`, `Sequência: ${view.season.streak} ${view.season.streak === 1 ? "dia" : "dias"} seguidos`,
    ...(view.collections[0] ? [`${view.collections[0].name}: ${view.collections[0].complete} de ${view.collections[0].albums.length}`] : []),
    `Amanhã nas bancas: ${view.tomorrow.title}`,
  ];
  const partes = h.split("*");
  const style = { "--folha": papel } as CSSProperties;
  const dataCurta = `${Number(today.dayKey.slice(8))} · ${MESES[Number(today.dayKey.slice(5, 7)) - 1].slice(0, 3).toLowerCase()} · ${today.dayKey.slice(0, 4)}`;
  const giroCarimbo = useMemo(() => { const r = seeded(`carimbo:${today.album.key}`); return (r() - 0.5) * 16; }, [today.album.key]);
  const ticker = leitura ? "do arquivo" : atualizando ? "atualizando…" : semSinal ? `sem sinal desde ${new Date(view.updatedAt).toTimeString().slice(0, 5)}` : vivo ? "ao vivo" : fechou ? "fechado" : `atualizado às ${new Date(view.updatedAt).toTimeString().slice(0, 5)}`;

  return (
    <MotionConfig reducedMotion="user">
    <div className={styles.wrap}>
      <Filtros />
      <motion.main ref={folhaRef} animate={folhaCtl} className={styles.folha} style={style} data-noite={noite || undefined} aria-label={`O Clássico, edição de ${today.date}${leitura ? ", do arquivo" : ""}`}>
        <div className={styles.miolo}>
          <header className={styles.cabeca}>
            <div className={`${styles.orelha} ${styles.orelhaEsq} ${styles.imprime}`}><span className={styles.caps}>Ano I</span><span className={styles.caps}>edição nº</span><span className={styles.nEd} role="img" aria-label={String(today.editionNo)}><Conta value={today.editionNo} /></span></div>
            <Masthead />
            <div className={`${styles.orelha} ${styles.orelhaDir} ${styles.imprime}`} style={{ animationDelay: "140ms" }}>
              <Ceu key={`c${tempo.i}`} tipo={tempo.frase.c} />
              <b key={`t${tempo.i}`} className={styles.previsao}>{tempo.frase.t}</b>
              <span key={`d${tempo.i}`} className={styles.previsao}>{tempo.frase.d}</span>
            </div>
          </header>
          <div className={`${styles.datas} ${styles.caps} ${styles.imprime}`} style={{ animationDelay: "160ms" }}>
            <span><span className={styles.soCel}>Edição nº {today.editionNo} · </span>{today.slot > 0 && "2ª edição · "}{today.date}</span><span>Preço: {Math.max(1, Math.round(total / 60))} minutos</span>{leitura && <button type="button" className={styles.edicao2} onClick={cal.onHoje}>voltar pra hoje</button>}{!leitura && !visita && today.progress.heard.length === 0 && <button type="button" className={styles.edicao2} disabled={sorteando} onClick={onSortear}>{sorteando ? "sorteando…" : "outro disco"}</button>}{!visita && today.podeSegunda && <button type="button" className={styles.edicao2} disabled={puxando} onClick={onSegunda} title="Puxa pra hoje o disco de amanhã">{puxando ? "rodando…" : "2ª edição"}</button>}<button type="button" className={styles.edicao2} aria-pressed={noite} onClick={onEdicao}>{noite ? "edição do dia" : "edição da noite"}</button>
          </div>
          <div className={`${styles.ticker} ${styles.imprime}`} style={{ animationDelay: "200ms" }}>
            {/* o último pedido falhou: a folha na tela é a da última vez que deu certo, e isso tem que estar escrito */}
            <button type="button" className={`${styles.vivo} ${styles.caps}`} data-ao={(vivo && !semSinal) || undefined} onClick={entrar} title="Entrar na Sala de Escuta">
              <i aria-hidden="true" />{ticker}<span className={styles.sala}>sala</span>
            </button>
            <div className={styles.corre} aria-hidden="true" onMouseEnter={() => { letreiroParado.current = true; }} onMouseLeave={() => { letreiroParado.current = false; }}><div ref={trilhoRef} className={styles.trilho}>{[0, 1].map((g) => <div key={g}>{linhasTicker.map((l, i) => <span key={i} ref={i === 0 && g === 0 ? vivoTxtRef : undefined}>{l}</span>)}</div>)}</div></div>
          </div>

          {view.outra && <Edicoes view={view} onVer={onVer} rotulo={leitura ? `Edições de ${today.date}` : "Edições de hoje"} />}

          <div className={styles.grade}>
            <article ref={leadRef} className={`${styles.lead} ${styles.imprime}`} style={{ animationDelay: "260ms" }}>
              <span className={styles.chapeu}>{today.headline.chapeu}</span>
              <h2 ref={mancheteRef} className={`${styles.manchete} ${extra ? styles.grande : ""}`} data-grifado={[...pen.started].some((id) => id.startsWith("grifo")) || undefined} aria-live="polite">
                {partes.map((parte, j) => { const pal = parte.split(/(\s+)/).filter(Boolean).map((w, k) => (/^\s+$/.test(w) ? w : <span key={k} data-p className={styles.p}>{w}</span>)); return j % 2 ? <mark key={j}>{pal}</mark> : <span key={j}>{pal}</span>; })}
              </h2>
              <p className={styles.fina}>{today.headline.fina}</p>
              <div className={styles.corpo}>
                <div>
                  <figure className={styles.foto}>
                    <div ref={capaRef} className={styles.capa}>
                      <CapaEstudio capa={capa} titulo={today.album.title} artista={today.album.artist} rotulo={rotulo} vivo={vivo} q={leitura ? today.progress.heardSec / Math.max(1, total) : ouvido}
                        virada={virada} verso={verso} selo={coverProxyUrl(seloDoLado(originais, Math.max(0, playingIndex >= 0 ? playingIndex : proxima), tracks.length))} tacada={today.progress.tacada} semente={today.album.key} />
                      <AnimatePresence>{fechou && <Carimbo key={`${today.album.key}${today.progress.tacada}`} texto={today.progress.tacada ? "de uma tacada" : "fechado"} sub={dataCurta} onBate={bate} gotas={!leitura} giro={giroCarimbo} tam={today.progress.tacada ? 0.62 : 0.86} noite={noite} cor={noite ? "#ff6b5f" : "#b3261e"} />}</AnimatePresence>
                    </div>
                    <figcaption>{today.album.title}, {today.album.artist}, {today.album.year}.{originais && <> Na edição original: {originais.edicao}.</>} <span className={styles.dica}>Dá pra puxar o disco pela borda.</span>{today.edition?.sourceUrl && <> <a href={today.edition.sourceUrl} target="_blank" rel="noreferrer">Abrir no Apple Music</a></>}</figcaption>
                  </figure>
                  <div className={styles.botoesCapa}>
                    <button type="button" className={styles.fio} aria-pressed={virada} onClick={() => setVirada((v) => !v)}>{virada ? "ver a capa" : "virar capa"}</button>
                    <button type="button" className={`${styles.fio} ${styles.forte}`} onClick={entrar}>entrar na sala</button>
                  </div>
                  {tracks.length > 0 && <Visor tracks={tracks} index={vivo ? playingIndex : proxima} tocando={vivo} pos={pos} disco={today.spotify} conta={view.spotify} slot={today.slot} leitura={leitura}
                    peloSpotify={Boolean(noAr)} onCutuca={() => setCutucada((n) => n + 1)} />}
                  {today.story && today.story.tres.length > 0 && (
                    <aside className={styles.naoperde} aria-label={(today.progress.complete ? fizeram : naoPerde)(today.story.tres.length)}><h3>{(today.progress.complete ? fizeram : naoPerde)(today.story.tres.length)}</h3><ol>
                      {today.story.tres.map((t) => <li key={t.faixa}><span className={styles.nn}>{dois(t.faixa)}</span><p><button type="button" className={styles.cita} onClick={(e) => cita(t.faixa - 1, e.currentTarget)}>{tracks[t.faixa - 1]?.name}</button>, {t.por.replace(/\.$/, "")}.</p></li>)}
                    </ol></aside>
                  )}
                </div>
                <div className={styles.materia}>
                  {today.story ? <>
                    <p className={styles.assina}>Do amigo</p>
                    <p className={styles.abre}><Citado texto={today.story.abre} tracks={tracks} onCita={cita} /></p>
                    {today.story.secoes.map((s) => <div key={s.titulo}><h3>{s.titulo}</h3><p><Citado texto={s.texto} tracks={tracks} onCita={cita} /></p></div>)}
                    {today.story.curiosidades && today.story.curiosidades.length > 0 && (
                      <div><h3>Pra contar na roda</h3><ul className={styles.curiosidades}>
                        {today.story.curiosidades.map((c) => <li key={c}><Citado texto={c} tracks={tracks} onCita={cita} /></li>)}
                      </ul></div>
                    )}
                  </> : <>
                    <p className={styles.assina}>Do amigo</p>
                    <p className={styles.abre}>{today.album.why}</p>
                  </>}
                </div>
              </div>
              {leitura || visita ? today.review && <Critica key={today.album.key} albumKey={today.album.key} title={today.album.title} review={today.review} onSalvar={onAvaliar} soLer />
                : (today.progress.complete || today.review) && <Critica key={today.album.key} albumKey={today.album.key} title={today.album.title} review={today.review} onSalvar={onAvaliar} />}
            </article>

            <aside className={`${styles.lateral} ${styles.imprime}`} style={{ animationDelay: "340ms" }}>
              {onOuvi && !leitura && tracks.length > 0 && <section><h2>O que tu ouviu</h2>
                <Ouvi tracks={tracks} ouvidas={heardSet} completo={today.progress.complete} onOuvi={onOuvi} />
              </section>}
              <section><h2>Boletim das faixas</h2>
                <Boletim titulo={today.album.title} tracks={tracks} notas={notas} tres={tres} ouvidas={heardSet} noAr={playingIndex} pos={pos} quebras={today.progress.breaks} intervalos={today.progress.intervalos ?? []} citada={citando?.i ?? null} />
              </section>
              <section><h2>Placar do dia</h2>
                <div className={styles.placar}>
                  <div className={styles.ancora} role="img" aria-label={`${today.progress.heard.length} de ${tracks.length} faixas`}><Roda semente={`placar:${today.dayKey}:${today.slot}`} ativo={fechou} folga={6} atraso={1.2} cor="var(--preto)" /><span className={styles.g}><Conta value={today.progress.heard.length} /><span className={styles.de}>/{tracks.length}</span></span><small>faixas</small></div>
                  <div role="img" aria-label={`${minutos} minutos`}><span className={styles.g}><Conta value={minutos} /><span className={styles.de}>′</span></span><small>minutos</small></div>
                  <div role="img" aria-label={`${quebras} ${quebras === 1 ? "quebra" : "quebras"}`}><span className={styles.g}><Conta value={quebras} /></span><small>{quebras === 1 ? "quebra" : "quebras"}</small></div>
                </div>
                {!leitura && <div className={styles.temporada}>
                  <div><Risquinhos dias={view.season.streak} hoje={today.progress.heard.length > 0} /><b>{view.season.streak}</b><span>{view.season.streak === 1 ? "dia seguido" : "dias seguidos"}</span></div>
                  <div><b>{view.season.complete}</b><span>discos inteiros</span></div>
                  <div><b>{view.season.tacadas}</b><span>de uma tacada</span></div>
                </div>}
                {!leitura && <button type="button" className={`${styles.edicao2} ${styles.manda}`} onClick={mandar}>mandar a primeira página</button>}
              </section>
              <section><CartaoMes month={view.month} papel={papel} aberto={today.dayKey} q={leitura ? 0 : today.slot > 0 ? 1 : ouvido} cal={cal} /></section>
              <section><Link className={styles.estanteLink} href="/classicos/estante" onPointerEnter={preparaEstante} onFocus={preparaEstante} onTouchStart={preparaEstante}>tua estante <span aria-hidden="true">→</span></Link></section>
            </aside>
          </div>

          {leitura ? <div className={styles.bancas}>
            <p>Edição de {today.date}, guardada como o dia terminou.</p>
            <button type="button" className={styles.fb} onClick={cal.onHoje}>voltar pra edição de hoje</button>
          </div> : <>
          <Tabela view={view} fechouHoje={fechou ? today.album.key : null} onTroca={() => setEstante((n) => n + 1)} />
          {!leitura && (view.voltas?.length ?? 0) > 0 && <Vitrola voltas={view.voltas} />}
          <Pilha view={view} noite={noite} hojeQ={ouvido} onVer={onVer} onAbrir={cal.onAbrir} />

          <div className={styles.bancas}>
            <p>Amanhã nas bancas: {view.tomorrow.title}, {view.tomorrow.artist}</p>
            <div className={styles.grupo} role="group" aria-label="Caderno de amanhã">
              <span className={styles.caps} style={{ color: "var(--cinza)" }}>caderno de amanhã</span>
              {visita ? <span className={styles.fb} aria-current="true">{GENRE_LABEL[view.today.nextGenre]}</span>
                : CLASSIC_GENRES.filter((g) => g === "mistura" || !view.cadernos?.length || view.cadernos.includes(g)).map((g) => <button key={g} type="button" className={styles.fb} aria-pressed={view.today.nextGenre === g} onClick={() => onGenre(g)}>{GENRE_LABEL[g]}</button>)}
              {onCadernos && <button type="button" className={styles.edicao2} onClick={onCadernos}>trocar os cadernos</button>}
            </div>
            {/* a 2ª edição é de hoje: fica numa caixa à parte do amanhã, e diz qual disco ela puxa */}
            {!visita && today.podeSegunda && <div className={styles.segunda}><span><b>2ª edição de hoje.</b> {today.album.title} fechou: {view.tomorrow.title} não precisa esperar até amanhã.</span><button type="button" className={styles.fb} disabled={puxando} onClick={onSegunda}>{puxando ? "rodando…" : `rodar ${view.tomorrow.title} hoje`}</button></div>}
          </div>
          </>}
        </div>
        <PenLayer pen={pen} signal={sinal} reduced={reduzido()} />
        {bolha && tracks[bolha.i] && <div className={styles.bolha} style={{ left: bolha.left, top: bolha.top }} role="status"><b>faixa {dois(bolha.i + 1)} · {mmss(tracks[bolha.i].durationSec)} · {heardSet.has(bolha.i) ? "ouvida" : playingIndex === bolha.i ? "no ar" : "ainda não"}</b>{notas.get(bolha.i) ?? tracks[bolha.i].name}</div>}
      </motion.main>
      <AnimatePresence>{porta && <PortaSala key="porta" de={porta} capa={capa} titulo={today.album.title} artista={today.album.artist} href={salaHref} />}</AnimatePresence>
      <dialog ref={dlgRef} className={styles.dlg} aria-labelledby="classicos-dlg">
        <canvas ref={cartaoRef} width={1080} height={1350} role="img" aria-label="A primeira página de hoje como cartão" />
        <div className={styles.pe}><span id="classicos-dlg">A primeira página de hoje</span><span style={{ display: "flex", gap: 8 }}><button type="button" onClick={() => void compartilhar()}>mandar</button><button type="button" onClick={() => dlgRef.current?.close()}>fechar</button></span></div>
      </dialog>
    </div>
    </MotionConfig>
  );
}

/** O nome do jornal ocupa o espaço entre as orelhas. */
/**
 * O "ouvi" do amigo, que não tem histórico de escuta: cada faixa marca (e
 * desmarca) na hora; "ouvi inteiro" marca as que faltam emendadas, como
 * quem ouviu o disco de uma vez. Enquanto o pedido vai, a faixa fica marcada.
 */
function Ouvi({ tracks, ouvidas, completo, onOuvi }: { tracks: Array<{ name: string; durationSec: number }>; ouvidas: Set<number>; completo: boolean; onOuvi: (faixas: number[], marcada: boolean) => Promise<boolean> }) {
  const [indo, setIndo] = useState<Map<number, boolean>>(new Map());
  const [falhou, setFalhou] = useState(false);
  const manda = async (faixas: number[], marcada: boolean) => {
    setFalhou(false);
    setIndo((atual) => new Map([...atual, ...faixas.map((i) => [i, marcada] as const)]));
    const ok = await onOuvi(faixas, marcada);
    setIndo((atual) => { const novo = new Map(atual); for (const i of faixas) novo.delete(i); return novo; });
    if (!ok) setFalhou(true);
  };
  const faltam = tracks.map((_, i) => i).filter((i) => !ouvidas.has(i));
  return (
    <div className={styles.ouvi}>
      <p className={styles.ouviDica}>Sem histórico de escuta, quem conta é tu: marca cada faixa quando ouvir. Na ordem e sem parar, vira tacada.</p>
      <ol>
        {tracks.map((track, i) => {
          const on = indo.get(i) ?? ouvidas.has(i);
          return (
            <li key={i}>
              <button type="button" aria-pressed={on} disabled={indo.has(i)} onClick={() => void manda([i], !on)} aria-label={`${track.name}: ${on ? "ouvida, desmarcar" : "marcar como ouvida"}`}>
                <span className={styles.ouviN}>{dois(i + 1)}</span>
                <span className={styles.ouviNome}>{track.name}</span>
                <span className={styles.ouviMarca} aria-hidden="true">{on ? "✓ ouvi" : "ouvi"}</span>
              </button>
            </li>
          );
        })}
      </ol>
      <button type="button" className={styles.fb} disabled={completo || !faltam.length || indo.size > 0} onClick={() => void manda(faltam, true)}>
        {completo ? "disco inteiro" : faltam.length === tracks.length ? "ouvi inteiro, de uma vez" : "ouvi o resto, de uma vez"}
      </button>
      {falhou && <p role="alert" className={styles.ouviDica}>Não deu pra marcar agora. Tenta de novo.</p>}
    </div>
  );
}

function Masthead() {
  const ref = useRef<HTMLHeadingElement>(null), t = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const mh = ref.current, span = t.current; if (!mh || !span) return;
    const mede = () => { mh.style.fontSize = "100px"; const w = span.getBoundingClientRect().width, W = mh.clientWidth; mh.style.fontSize = `${Math.min(150, ((100 * W) / Math.max(w, 1)) * 0.97).toFixed(1)}px`; };
    mede(); void document.fonts?.ready.then(mede);
    const ro = new ResizeObserver(mede); ro.observe(mh);
    return () => ro.disconnect();
  }, []);
  return <h1 ref={ref} className={`${styles.masthead} ${styles.imprime}`} style={{ animationDelay: "80ms" }}><span ref={t}>O Clássico</span></h1>;
}

/**
 * Texto da matéria com as faixas citadas viradas botão: a caneta liga a citação ao boletim.
 * Cada faixa vira botão uma vez só por trecho: o mesmo nome de novo costuma ser outra
 * coisa ("Stronger usa Harder, Better, Faster, Stronger", a do Daft Punk).
 */
function Citado({ texto, tracks, onCita }: { texto: string; tracks: Array<{ name: string }>; onCita: (i: number, el: HTMLElement) => void }) {
  let nomes = tracks.map((t, i) => ({ n: t.name, i })).filter((t) => t.n.length >= 4).sort((a, b) => b.n.length - a.n.length);
  const out: ReactNode[] = []; let resto = texto, k = 0;
  while (resto) {
    let melhor: { at: number; n: string; i: number } | null = null;
    for (const t of nomes) { const at = resto.indexOf(t.n); if (at >= 0 && (!melhor || at < melhor.at)) melhor = { at, n: t.n, i: t.i }; }
    if (!melhor) { out.push(resto); break; }
    const alvo = melhor;
    out.push(resto.slice(0, alvo.at));
    out.push(<button key={k++} type="button" className={styles.cita} aria-label={`${alvo.n}, faixa ${alvo.i + 1}`} onClick={(e) => onCita(alvo.i, e.currentTarget)}>{alvo.n}</button>);
    resto = resto.slice(alvo.at + alvo.n.length);
    nomes = nomes.filter((t) => t.i !== alvo.i);
  }
  return <>{out}</>;
}

/** Os risquinhos da sequência: quatro em pé e um atravessado; o de hoje é da caneta. */
function Risquinhos({ dias, hoje }: { dias: number; hoje: boolean }) {
  const antes = useRef(dias);
  const novo = dias > antes.current; antes.current = dias;
  const mostrados = Math.min(dias, 10);
  return <svg className={styles.risq} viewBox="0 0 130 34" aria-hidden="true">{Array.from({ length: mostrados }, (_, k) => {
    const g = Math.floor(k / 5), p = k % 5, x0 = 4 + g * 44, ehHoje = hoje && k === mostrados - 1;
    const d = p < 4 ? `M${x0 + p * 9 + 1} 4 L${x0 + p * 9 - 1} 30` : `M${x0 - 5} 26 L${x0 + 33} 8`;
    return <path key={k} d={d} fill="none" stroke={ehHoje ? "#f3d31b" : "currentColor"} strokeWidth={ehHoje ? 5 : 2.6} strokeLinecap="round" className={ehHoje && novo ? styles.novo : undefined} />;
  })}</svg>;
}

type Prateleira = CollectionShelf | "andamento";

/** A tabela das coleções, em prateleiras, com a estante de lombadas; quem sobe de posição desliza pro lugar novo. */
function Tabela({ view, fechouHoje, onTroca }: { view: ClassicsView; fechouHoje: string | null; onTroca: () => void }) {
  const tbody = useRef<HTMLTableSectionElement>(null);
  const antes = useRef<Map<string, number> | null>(null), ordem = useRef<Map<string, number> | null>(null);
  const comecadas = view.collections.filter((c) => c.pct > 0);
  const [prateleira, setPrateleira] = useState<Prateleira>(comecadas.length ? "andamento" : "recortes");
  const linhas = prateleira === "andamento" ? comecadas : view.collections.filter((c) => c.shelf === prateleira);
  const posAntes = ordem.current;
  // só desliza quando a ordem muda de verdade, e mede cada linha contra a própria tabela: medida contra a janela,
  // qualquer redesenho no meio de uma rolagem (o mouse passando numa faixa) parecia troca de posição e a tabela inteira tremia
  const sequencia = linhas.map((c) => c.key).join("|");
  useLayoutEffect(() => {
    const tb = tbody.current; if (!tb) return;
    const base = tb.getBoundingClientRect().top;
    const agora = new Map([...tb.children].map((tr) => [(tr as HTMLElement).dataset.n ?? "", tr.getBoundingClientRect().top - base]));
    if (antes.current && !reduzido()) for (const tr of tb.children) { const n = (tr as HTMLElement).dataset.n ?? "", a = antes.current.get(n), b = agora.get(n); if (a != null && b != null && Math.abs(a - b) > 1) tr.animate([{ transform: `translateY(${a - b}px)` }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(.22,1,.36,1)" }); }
    antes.current = agora;
  }, [sequencia]);
  // a posição de antes, pro "▲" de quem subiu: vale até o próximo redesenho, como sempre foi
  useLayoutEffect(() => { ordem.current = new Map(linhas.map((c, i) => [c.key, i])); });
  const trocar = (p: Prateleira) => { antes.current = null; ordem.current = null; setPrateleira(p); onTroca(); };
  const tique = <svg viewBox="0 0 18 11" aria-hidden="true"><path d="M2 6 L7 10 L16 2" fill="none" stroke="#f3d31b" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  const fechadas = view.collections.filter((c) => c.complete === c.albums.length).length;
  return <section className={styles.secao}>
    <h2>Tabela das coleções</h2>
    <p className={styles.placar2}>{view.collections.length} coleções · {fechadas} {fechadas === 1 ? "fechada" : "fechadas"}</p>
    <div className={styles.prateleiras} role="group" aria-label="Prateleira">
      {comecadas.length > 0 && <button type="button" className={styles.fb} aria-pressed={prateleira === "andamento"} onClick={() => trocar("andamento")}>em andamento</button>}
      {COLLECTION_SHELVES.map((p) => <button key={p} type="button" className={styles.fb} aria-pressed={prateleira === p} onClick={() => trocar(p)}>{SHELF_LABEL[p]}</button>)}
    </div>
    <div className={styles.rolaTabela}><table className={styles.tabela}><thead><tr><th>pos</th><th>coleção</th><th className={styles.num}>ouvidos</th><th className={`${styles.num} ${styles.opc}`}>%</th><th>estante</th></tr></thead>
      <tbody ref={tbody}>{linhas.map((c, i) => { const sobe = posAntes ? (posAntes.get(c.key) ?? i) - i : 0, fechada = c.complete === c.albums.length; return (
        <tr key={c.key} data-n={c.key} className={sobe > 0 ? styles.mexeu : undefined}>
          <td className={styles.pos}>{i + 1}º</td><td className={styles.nome}>{c.name}{fechada && <span className={styles.selo}>fechada</span>}{sobe > 0 && <span className={styles.sobe}>▲ {sobe}</span>}</td>
          <td className={`${styles.num} ${styles.ouvidos}`}>{c.complete} de {c.albums.length}</td><td className={`${styles.num} ${styles.opc}`}>{c.pct}</td>
          <td><span className={styles.estante}>{c.albums.map((a) => <Lombada key={a.key} albumKey={a.key} titulo={a.title} capa={a.artworkUrl} state={a.state} tique={a.state === "tacada" ? tique : null} fechouHoje={a.key === fechouHoje} />)}</span></td>
        </tr>); })}</tbody></table></div>
  </section>;
}

/** Uma lombada: enche na cor da capa conforme o disco foi ouvido. */
function Lombada({ albumKey, titulo, capa, state, tique, fechouHoje }: { albumKey: string; titulo: string; capa: string | null; state: AlbumState; tique: ReactNode; fechouHoje: boolean }) {
  const [cor, setCor] = useState<string | null>(null);
  useEffect(() => { let alive = true; void carrega(coverProxyUrl(capa)).then((img) => { if (alive && img) setCor(tintaDe(readTint(img))); }); return () => { alive = false; }; }, [capa]);
  const q = frac(state);
  return <span className={styles.lomb} data-lomb={albumKey} data-nada={q ? undefined : true} style={{ "--c": cor ?? "#3a3732", "--q": `${Math.round(q * 100)}%` } as CSSProperties} title={`${titulo}${state ? `: ${estadoTexto(state)}` : ""}`}>{tique}<Roda semente={`lomb:${albumKey}`} ativo={fechouHoje} folga={7} espessura={2.2} atraso={1.6} cor="var(--preto)" /></span>;
}

/** As edições anteriores: cada dia na cor do disco, com a foto impressa até onde tu ouviu. */
const NOTAS = ["fraco", "tem seus momentos", "bom", "ótimo", "obra-prima"];

/** A crítica do leitor: aparece quando o disco fecha; depois de publicada, dá pra reescrever. */
function Critica({ albumKey, title, review, onSalvar, soLer }: { albumKey: string; title: string; review: ClassicsView["today"]["review"]; onSalvar: (albumKey: string, rating: number, comment: string) => Promise<boolean>; soLer?: boolean }) {
  const [editando, setEditando] = useState(!review);
  const [nota, setNota] = useState(review?.rating ?? 0);
  const [mira, setMira] = useState(0);
  const [texto, setTexto] = useState(review?.comment ?? "");
  const [salvando, setSalvando] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nota || salvando) return;
    setSalvando(true);
    const ok = await onSalvar(albumKey, nota, texto);
    setSalvando(false); setFalhou(!ok);
    if (ok) setEditando(false);
  };
  if (review && !editando) return <section className={`${styles.linha} ${styles.critica}`} aria-label="A crítica do leitor">
    <h3 className={styles.rotulo}>A crítica do leitor {!soLer && <button type="button" className={styles.edicao2} onClick={() => { setNota(review.rating); setTexto(review.comment ?? ""); setEditando(true); }}>reescrever</button>}</h3>
    <p className={styles.estrelas} role="img" aria-label={`${review.rating} de 5 estrelas`}>{[1, 2, 3, 4, 5].map((n) => <span key={n} data-on={n <= review.rating || undefined}>★</span>)}<span className={styles.notaRotulo}>{NOTAS[review.rating - 1]}</span></p>
    {review.comment && <blockquote className={styles.citacao}><span data-critica-texto>{review.comment}</span></blockquote>}
  </section>;
  const ver = mira || nota;
  return <form className={`${styles.linha} ${styles.critica}`} aria-label={`A crítica do leitor sobre ${title}`} onSubmit={(event) => void salvar(event)}>
    <h3 className={styles.rotulo}>A crítica do leitor <span>{title}</span></h3>
    <div className={styles.estrelas} onMouseLeave={() => setMira(0)}>
      {[1, 2, 3, 4, 5].map((n) => <button key={n} type="button" aria-pressed={nota === n} aria-label={`${n} ${n === 1 ? "estrela" : "estrelas"}`} data-on={n <= ver || undefined}
        onMouseEnter={() => setMira(n)} onClick={() => setNota(n)}>★</button>)}
      <span className={styles.notaRotulo}>{ver ? NOTAS[ver - 1] : "quantas estrelas?"}</span>
    </div>
    <textarea className={styles.comentario} value={texto} onChange={(event) => setTexto(event.target.value)} maxLength={1000} rows={3} placeholder="o que ficou do disco" aria-label="Teu comentário" />
    <div className={styles.criticaPe}>
      {falhou && <span>não salvou, tenta de novo</span>}
      {review && <button type="button" className={styles.edicao2} onClick={() => setEditando(false)}>cancelar</button>}
      <button type="submit" className={styles.fb} disabled={!nota || salvando}>{salvando ? "salvando…" : review ? "reescrever" : "publicar"}</button>
    </div>
  </form>;
}

/** O estado de uma edição de hoje, do jeito que a pilha e as abas contam. */
const estadoHoje = (e: ClassicsView["today"]): AlbumState => {
  const n = e.edition?.tracks.length ?? 0, heard = e.progress.heard.length;
  return e.progress.tacada ? "tacada" : e.progress.complete ? "inteiro" : heard ? { heard, total: n } : null;
};

/** As duas edições de hoje, lado a lado: a aberta fica impressa em negativo; a outra, um clique. */
function Edicoes({ view, onVer, rotulo }: { view: ClassicsView; onVer: (slot: number) => void; rotulo: string }) {
  const edicoes = [view.today, ...(view.outra ? [view.outra] : [])].sort((x, y) => x.slot - y.slot);
  return <nav id="classicos-edicoes" className={`${styles.edicoes} ${styles.imprime}`} style={{ animationDelay: "230ms" }} aria-label={rotulo}>
    {edicoes.map((e) => { const aberta = e.slot === view.today.slot, estado = estadoTexto(estadoHoje(e), e.edition?.tracks.length ?? 1); return (
      <button key={e.slot} type="button" aria-pressed={aberta} onClick={() => { if (!aberta) onVer(e.slot); }}>
        <b>{e.slot > 0 ? "2ª edição" : "1ª edição"} · nº {e.editionNo}</b>
        <span>{e.album.title}</span>
        <small>{e.album.artist}{estado ? ` · ${estado}` : ""}</small>
      </button>); })}
  </nav>;
}

/** De volta à vitrola: os discos que já passaram e tocaram de novo hoje. Uma nota de rodapé, sem placar. */
function Vitrola({ voltas }: { voltas: ClassicsView["voltas"] }) {
  return <section className={styles.vitrola} aria-label="De volta à vitrola">
    <h3>De volta à vitrola</h3>
    <ul>{voltas.map((v, i) => (
      <motion.li key={v.albumKey} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ ...MOLA, delay: i * 0.06 }}>
        <i style={{ backgroundImage: v.artworkUrl ? `url("${coverProxyUrl(v.artworkUrl)}")` : undefined }} aria-hidden="true" />
        <span><b>{v.title}</b> {v.inteiro ? "inteiro de novo" : v.faixas === 1 ? "uma faixa, hoje" : `${v.faixas} faixas, hoje`}</span>
      </motion.li>
    ))}</ul>
  </section>;
}

/** As últimas edições, empilhadas: cada uma abre a folha daquele dia; as de hoje trocam a aba. */
function Pilha({ view, hojeQ, noite, onVer, onAbrir }: { view: ClassicsView; hojeQ: number; noite: boolean; onVer: (slot: number) => void; onAbrir: (dayKey: string, slot?: number) => void }) {
  const { today } = view;
  // as edições de hoje entram na ordem em que saíram; a aberta na folha ganha o contorno
  const deHoje = [today, ...(view.outra ? [view.outra] : [])].sort((x, y) => x.slot - y.slot).map((e) => {
    const aberta = e.slot === today.slot, total = (e.edition?.tracks ?? []).reduce((s, t) => s + t.durationSec, 0);
    return { dayKey: e.dayKey, slot: e.slot, day: Number(e.dayKey.slice(8)), editionNo: e.editionNo, albumKey: e.album.key, title: e.album.title, artworkUrl: e.edition?.artworkUrl ?? null,
      headline: e.headline.h.replace(/\*/g, ""), state: aberta ? null : estadoHoje(e), progress: aberta ? hojeQ : e.progress.heardSec / Math.max(1, total), hoje: aberta, rating: e.review?.rating ?? null };
  });
  const itens = [...view.past.map((p) => ({ ...p, hoje: false })), ...deHoje];
  return <section className={styles.secao}>
    <h2>Edições anteriores</h2>
    <p className={styles.placar2}>Toca numa edição pra ler de novo; as mais antigas estão no calendário.</p>
    <div className={styles.pilha}>{itens.map((e, i) => {
      const rotulo = `${e.dayKey === today.dayKey ? "hoje" : `${dois(e.day)}/${e.dayKey.slice(5, 7)}`}${e.slot > 0 ? " · 2ª ed." : ""}`;
      return <Edicao key={`${e.dayKey}-${e.slot}`} item={e} rotulo={rotulo} noite={noite} r={((i * 5) % 7) - 3}
        onAbrir={e.hoje ? undefined : () => (e.dayKey === today.dayKey ? onVer(e.slot) : onAbrir(e.dayKey, e.slot))} />;
    })}</div>
  </section>;
}

function Edicao({ item, rotulo, r, noite, onAbrir }: { noite: boolean; rotulo: string; onAbrir?: () => void; item: { dayKey: string; day: number; editionNo: number; title: string; artworkUrl: string | null; headline: string; state: AlbumState; progress: number; hoje: boolean; rating: number | null }; r: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [papel, setPapel] = useState("#ebe6da");
  useEffect(() => {
    let alive = true;
    void carrega(coverProxyUrl(item.artworkUrl)).then((img) => {
      if (!alive || !cv.current) return;
      const fam = familia(), tint = img ? readTint(img) : null, fundo = folhaDe(tint, noite);
      setPapel(fundo);
      const s = cenaParada((img as Fonte | null) ?? capaTipografica(item.title, "", 0, fam), tint, item.title, fam), q = item.progress;
      imprime(cv.current, s, 0.5 + 0.5 * q, q >= 1 ? 1 : 0, fundo, s);
    });
    return () => { alive = false; };
  }, [item.artworkUrl, item.title, item.progress, noite]);
  return <article className={`${styles.edicao} ${item.hoje ? styles.edicaoHoje : ""}`} style={{ "--r": `${r}deg`, "--fm": papel } as CSSProperties}>
    <div className={styles.mh}>O Clássico</div>
    <div className={styles.dt}>{rotulo} · nº {item.editionNo}</div>
    <div className={styles.hd}>{item.headline}</div>
    <canvas ref={cv} role="img" aria-label={`Foto de ${item.title}`} />
    <div className={styles.ln} /><div className={styles.ln} /><div className={styles.ln} />
    {item.state === "tacada" && <span className={styles.ex}>extra</span>}
    {item.rating && <div className={styles.nota} role="img" aria-label={`${item.rating} de 5 estrelas`}>{"★".repeat(item.rating)}<span>{"★".repeat(5 - item.rating)}</span></div>}
    {onAbrir && <button type="button" className={styles.abreEd} onClick={onAbrir} aria-label={`Ler a edição de ${rotulo}, nº ${item.editionNo}: ${item.headline}`} />}
  </article>;
}

/** O cartão 1080×1350: desenhado num canvas solto (no diálogo fechado o Chrome ignora peso e largura da fonte) e copiado. */
function desenhaCartao(dst: HTMLCanvasElement, view: ClassicsView, papel: string, foto: FotoDoDia, feito: number, fam: string) {
  const { today } = view, W = 1080, H = 1350, M = 64;
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d")!;
  const fonte = (w: number, t: number, s = "normal") => { x.font = `${w} ${t}px ${fam}`; try { x.fontStretch = s as CanvasFontStretch; } catch { /* sem suporte */ } };
  const esp = (v: string) => { try { x.letterSpacing = v as `${number}px`; } catch { /* sem suporte */ } };
  x.fillStyle = papel; x.fillRect(0, 0, W, H);
  x.fillStyle = "rgba(22,21,19,.05)"; for (let yy = 2; yy < H; yy += 7) for (let xx = 2; xx < W; xx += 7) x.fillRect(xx, yy, 1.3, 1.3);
  x.fillStyle = "#161513"; fonte(700, 21); esp("3px"); x.textAlign = "left"; x.fillText(`EDIÇÃO Nº ${today.editionNo}`, M, 90); x.textAlign = "right"; x.fillText(today.date.replace(/^[^,]+, /, "").toUpperCase(), W - M, 90); esp("0px");
  x.fillRect(M, 106, W - 2 * M, 3);
  fonte(900, 100, "semi-expanded"); const mt = Math.min(190, (100 * (W - 2 * M)) / x.measureText("O CLÁSSICO").width); fonte(900, mt, "semi-expanded"); x.textAlign = "center"; x.fillText("O CLÁSSICO", W / 2, 128 + mt * 0.8);
  const yR = 128 + mt * 0.8 + 24; x.fillRect(M, yR, W - 2 * M, 3); x.fillRect(M, yR + 7, W - 2 * M, 1.5);
  fonte(760, 21); esp("4px"); const chT = today.headline.chapeu.toUpperCase(), chW = x.measureText(chT).width + 28; x.fillRect(M, yR + 30, chW, 40); x.fillStyle = papel; x.textAlign = "left"; x.fillText(chT, M + 14, yR + 57); x.fillStyle = "#161513"; esp("0px");
  const p = today.headline, pals: Array<{ w: string; m: boolean; ww?: number }> = [];
  p.h.split("*").forEach((parte, j) => parte.split(/\s+/).filter(Boolean).forEach((w) => pals.push({ w: w.toUpperCase(), m: j % 2 === 1 })));
  const rec = p.extra ? 30 : 0; let tam = p.extra ? 220 : 124, linhas: Array<Array<{ w: string; m: boolean; ww: number }>> = [];
  for (; tam >= 56; tam -= 4) {
    fonte(900, tam, "extra-condensed"); const sp = x.measureText(" ").width; linhas = []; let cur: Array<{ w: string; m: boolean; ww: number }> = [], cw = 0;
    for (const pw of pals) { const ww = x.measureText(pw.w).width; if (cur.length && cw + sp + ww > W - 2 * M - 2 * rec) { linhas.push(cur); cur = []; cw = 0; } cw += (cur.length ? sp : 0) + ww; cur.push({ ...pw, ww }); }
    if (cur.length) linhas.push(cur);
    if (linhas.length <= (p.extra ? 2 : 3)) break;
  }
  fonte(900, tam, "extra-condensed"); const sp = x.measureText(" ").width, lh = tam * 0.9, y0 = yR + 86, caixas: Rect[] = [];
  linhas.forEach((ln, li) => {
    const yy = y0 + lh * (li + 1) - lh * 0.12;
    let xx = M + rec; const pos = ln.map((pw) => { const p0 = xx; xx += pw.ww + sp; return p0; });
    // o marca-texto passa uma vez por palavras seguidas, e a ponta redonda não invade a palavra de fora
    const lw = tam * 0.46, r = lw / 2;
    for (let i = 0; i < ln.length; i++) {
      if (!ln[i].m) continue;
      let j = i; while (j + 1 < ln.length && ln[j + 1].m) j++;
      const ini = pos[i] - 6 + r, fim = pos[j] + ln[j].ww + 6 - r;
      x.save(); x.strokeStyle = "#f3d31b"; x.globalAlpha = 0.92; x.lineCap = "round"; x.lineWidth = lw; x.beginPath(); x.moveTo(ini, yy - tam * 0.3); x.lineTo(Math.max(ini, fim), yy - tam * 0.34); x.stroke(); x.restore();
      i = j;
    }
    ln.forEach((pw, k) => { x.textAlign = "left"; x.fillText(pw.w, pos[k], yy); caixas.push({ x: pos[k], y: yy - tam * 0.74, w: pw.ww, h: tam * 0.76 }); });
  });
  if (p.extra && caixas.length) { const u = uniao(caixas); x.save(); x.strokeStyle = "#f3d31b"; x.lineWidth = 9; x.lineCap = "round"; x.stroke(new Path2D(roda(u.x + u.w / 2, u.y + u.h / 2, u.w / 2 + 26, u.h / 2 + 22, 1.3))); x.restore(); }
  const yM = y0 + lh * linhas.length + (p.extra ? 30 : 8);
  fonte(500, 32); x.textAlign = "left"; x.fillStyle = "#34312c"; const fl: string[] = []; let cur = "";
  for (const w of p.fina.split(/\s+/)) { const t = cur ? `${cur} ${w}` : w; if (cur && x.measureText(t).width > W - 2 * M) { fl.push(cur); cur = w; } else cur = t; } if (cur) fl.push(cur);
  const fls = fl.slice(0, 2); if (fl.length > 2) fls[1] = `${fls[1].replace(/\s+\S*$/, "")}…`;
  fls.forEach((l, i) => x.fillText(l, M, yM + 34 + i * 40)); x.fillStyle = "#161513";
  const yF = yM + 34 + (fls.length - 1) * 40 + 32, fh = Math.round(Math.max(280, Math.min(488, H - 140 - yF))), fw = Math.round((fh * 17) / 12), fy = yF;
  const total = (today.edition?.tracks ?? []).reduce((s, t) => s + t.durationSec, 0), q = feito / Math.max(1, total);
  x.save(); x.translate(M, fy);
  if (today.progress.complete) foto.hojeAlta(345, 0); foto.hoje(345, 0.5);
  pinta(x, fw, fh, foto.baixa, 0.5 + 0.5 * q, today.progress.complete ? 1 : 0, papel, foto.alta); x.restore();
  const cx0 = M + fw + 36, nT = Math.round(Math.min(96, (fh / 3) * 0.62));
  const linhaPl: Array<[string, string]> = [[`${today.progress.heard.length}/${today.edition?.tracks.length ?? 0}`, "faixas"], [`${Math.floor(feito / 60)}'`, "minutos"], [String(view.season.streak), view.season.streak === 1 ? "dia seguido" : "dias seguidos"]];
  linhaPl.forEach(([n, r], i) => { const yy = fy + i * (fh / 3); fonte(900, nT, "extra-condensed"); x.textAlign = "left"; x.fillText(n, cx0, yy + nT * 0.82); fonte(700, 19); esp("3px"); x.fillText(r.toUpperCase(), cx0, yy + nT * 0.82 + 30); esp("0px"); if (i < 2) x.fillRect(cx0, yy + fh / 3 - 12, W - M - cx0, 1.5); });
  x.fillRect(M, H - 110, W - 2 * M, 3);
  fonte(880, 44, "condensed"); x.textAlign = "left"; x.fillText("arcadium", M, H - 52); fonte(500, 22); x.textAlign = "right"; x.fillText("o jornal da tua jornada", W - M, H - 58);
  const d = dst.getContext("2d")!; d.clearRect(0, 0, W, H); d.drawImage(c, 0, 0);
}
