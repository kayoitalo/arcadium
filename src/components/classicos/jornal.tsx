"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { coverProxyUrl } from "@/lib/cover";
import { Telinha } from "./telinha";
import { readTint } from "@/lib/cover-tint";
import { privateFetch } from "@/lib/http/private-fetch";
import type { AlbumState, ClassicMonth, ClassicsView } from "@/modules/classics/application/classics-service";
import { CLASSIC_GENRES, COLLECTION_SHELVES, GENRE_LABEL, SHELF_LABEL, type ClassicGenre, type CollectionShelf } from "@/modules/classics/domain/catalog";
import { PenLayer } from "@/components/amigo/fala";
import { band, circle, seeded } from "@/components/amigo/gestures";
import { boxOf, textLines } from "@/components/amigo/measure";
import type { TraceGesture } from "@/components/amigo/trace";
import { usePen, type PenDrawing, type PenNote } from "@/components/amigo/use-pen";
import { roda, uniao, type Rect } from "./tracos";
import { Conta } from "./conta";
import { FotoDoDia, capaTipografica, carrega, cenaParada, folhaDe, imprime, pinta, tintaDe, type Fonte } from "./foto";
import { previsaoDoDia } from "@/modules/classics/domain/previsao";
import { Ceu } from "./ceu";
import { NoSpotify, useNoAr } from "./no-spotify";
import styles from "./jornal.module.css";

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
  const [view, setView] = useState<ClassicsView | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // a folha guardada neste aparelho está na tela enquanto a de agora não chega
  const [doCache, setDoCache] = useState(false);

  // a última folha do dia, guardada: volta pra aba e ela já está ali; a rotativa fica pra primeira do dia
  useEffect(() => {
    const guardada = lerFolha();
    if (guardada) { setView((atual) => atual ?? guardada); setDoCache(true); }
  }, []);

  const carregar = useCallback(async (init?: RequestInit) => {
    try {
      const response = await privateFetch("/api/classics", { cache: "no-store", ...init });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload) throw new Error(payload?.error ?? "O jornal não saiu agora.");
      setView(payload as ClassicsView); setErro(null); setDoCache(false);
      guardarFolha(payload as ClassicsView);
      return true;
    } catch (error) { setErro((error as Error).message); return false; }
  }, []);

  // uma vez por entrada na aba; se a primeira não vem (rede, servidor acordando), tenta mais duas, com respiro crescente
  useEffect(() => {
    let alive = true, timer = 0;
    const tenta = async (vez: number) => { if (!(await carregar()) && alive && vez < 3) timer = window.setTimeout(() => void tenta(vez + 1), 2_000 * vez); };
    void tenta(1);
    return () => { alive = false; window.clearTimeout(timer); };
  }, [carregar]);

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

  if (!mostrada) return <Rotativa erro={erro} noite={noite} />;
  const leitura = antiga !== null;
  // uma folha por edição: trocar de disco reimprime a página, sem herdar a festa da tacada da outra
  return <Folha key={`${leitura ? "arq" : "hoje"}-${mostrada.today.dayKey}-${mostrada.today.slot}`} view={mostrada} leitura={leitura} onVer={ver} semSinal={!leitura && (erro !== null || mostrada.liveDown)} atualizando={!leitura && doCache && erro === null} onGenre={escolher} noite={noite} onEdicao={virarEdicao} onSortear={sortear} sorteando={sorteando} onSegunda={segunda} puxando={puxando} onAvaliar={avaliar} onRecarregar={recarregar}
    cal={{ onAbrir: (dayKey, slot) => void abrir(dayKey, slot), onMes: (chave) => void irMes(chave), onHoje: voltarHoje, abrindo, virando, naoAbriu, naoVirou }} />;
}

/** O que o calendário e a pilha fazem: abrir uma edição que passou, virar o mês e voltar pra hoje. */
interface Navega { onAbrir: (dayKey: string, slot?: number) => void; onMes: (chave: string) => void; onHoje: () => void; abrindo: string | null; virando: boolean; naoAbriu: string | null; naoVirou: string | null }

const EDICAO_KEY = "arcadium:classicos:edicao";
const FOLHA_KEY = "arcadium:classicos:folha";
/** O dia de hoje neste aparelho, AAAA-MM-DD. */
const hojeAqui = () => new Date().toLocaleDateString("en-CA");

/** A folha guardada, se ainda é a de hoje: de outro dia, mostrar seria mentir a manchete. */
function lerFolha(): ClassicsView | null {
  try {
    const guardada = JSON.parse(window.localStorage.getItem(FOLHA_KEY) ?? "null") as ClassicsView | null;
    return guardada?.month?.hoje === hojeAqui() && guardada.today?.dayKey ? guardada : null;
  } catch { return null; }
}
function guardarFolha(view: ClassicsView) {
  try { window.localStorage.setItem(FOLHA_KEY, JSON.stringify(view)); } catch { /* aparelho sem espaço: só não guarda */ }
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
  const frases = useMemo(() => previsaoDoDia(album.genreKey, dayKey, { tacada: progress.tacada, quebras: progress.breaks.length }),
    [album.genreKey, dayKey, progress.tacada, progress.breaks.length]);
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

const estadoTexto = (s: AlbumState, total?: number) => (s === "tacada" ? "de uma tacada" : s === "inteiro" ? "inteiro" : s ? `${s.heard} de ${s.total}` : total ? "ainda não" : "");
const frac = (s: AlbumState) => (s === "tacada" || s === "inteiro" ? 1 : s ? s.heard / Math.max(1, s.total) : 0);

/** A folha: a edição de hoje, ou uma que passou (`leitura`), com o mesmo papel e sem o que só vale pra hoje. */
function Folha({ view, leitura, cal, onVer, semSinal, atualizando, onGenre, noite, onEdicao, onSortear, sorteando, onSegunda, puxando, onAvaliar, onRecarregar }: { view: ClassicsView; leitura: boolean; cal: Navega; onVer: (slot: number) => void; semSinal: boolean; atualizando: boolean; onGenre: (genre: ClassicGenre) => void; noite: boolean; onEdicao: () => void; onSortear: () => void; sorteando: boolean; onSegunda: () => void; puxando: boolean; onAvaliar: (albumKey: string, rating: number, comment: string) => Promise<boolean>; onRecarregar: () => void }) {
  const { today } = view;
  const tracks = useMemo(() => today.edition?.tracks ?? [], [today.edition]);
  const total = useMemo(() => tracks.reduce((s, t) => s + t.durationSec, 0), [tracks]);
  const heardSet = useMemo(() => new Set(today.progress.heard), [today.progress.heard]);
  // com o Spotify contando, o que toca vem de lá a cada 20 s, com a posição; sem ele, o que veio com a folha
  const noAr = useNoAr(!leitura && view.spotify === "conta" && today.spotify !== null, today.dayKey, today.slot, onRecarregar);
  const playingIndex = noAr !== undefined ? noAr?.index ?? -1 : today.playing?.index ?? -1;
  // desde quando a faixa no ar começou, pela posição que o Spotify deu; sem posição, desde que a gente viu
  const desdeNoAr = noAr ? noAr.lidoEm - noAr.progressMs : noAr === undefined && today.playing?.progressMs != null ? Date.parse(view.updatedAt) - today.playing.progressMs : null;

  const folhaRef = useRef<HTMLElement>(null);
  const [tint, setTint] = useState<string | null>(null);
  const [largura, setLargura] = useState(0);
  const papel = folhaDe(tint, noite);

  // ── a folha muda de largura: a foto reimprime no tamanho novo ──
  useEffect(() => {
    const folha = folhaRef.current; if (!folha) return;
    let t = 0;
    const ro = new ResizeObserver(() => { window.clearTimeout(t); t = window.setTimeout(() => setLargura(folha.offsetWidth), 160); });
    ro.observe(folha);
    return () => { ro.disconnect(); window.clearTimeout(t); };
  }, []);

  // ── a capa: pelo proxy, com a cor dela no papel ──
  const fotoRef = useRef<FotoDoDia | null>(null);
  const [capaPronta, setCapaPronta] = useState(0);
  useEffect(() => {
    let alive = true;
    const fam = familia();
    fotoRef.current = new FotoDoDia(capaTipografica(today.album.title, today.album.artist, today.album.year, fam), null, today.album.title, fam);
    setCapaPronta((n) => n + 1);
    void carrega(coverProxyUrl(today.edition?.artworkUrl)).then((image) => {
      if (!alive || !image) return;
      const t = readTint(image);
      fotoRef.current = new FotoDoDia(image as Fonte, t, today.album.title, fam);
      setTint(t); setCapaPronta((n) => n + 1);
    });
    return () => { alive = false; };
  }, [today.album.title, today.album.artist, today.album.year, today.edition?.artworkUrl]);

  // ── o que está no ar: desde quando a gente viu, pra estimar a posição ──
  // o relógio de cada quadro lê daqui: o laço de animação nasce uma vez e não pode ficar com o jornal da primeira leitura
  const tocando = useRef<{ index: number; desde: number }>({ index: -1, desde: 0 });
  if (tocando.current.index !== playingIndex || (desdeNoAr !== null && Math.abs(tocando.current.desde - desdeNoAr) > 1_500)) tocando.current = { index: playingIndex, desde: desdeNoAr ?? Date.now() };
  const agora = useRef({ tracks, heardSec: today.progress.heardSec, heardSet });
  agora.current = { tracks, heardSec: today.progress.heardSec, heardSet };
  const posDe = () => { const { index, desde } = tocando.current, t = agora.current.tracks[index]; if (index < 0 || !t) return 0; return Math.min(0.97, (Date.now() - desde) / 1000 / t.durationSec); };
  const feitoSeg = () => { const { index } = tocando.current, a = agora.current; return a.heardSec + (index >= 0 && !a.heardSet.has(index) ? posDe() * (a.tracks[index]?.durationSec ?? 0) : 0); };

  // ── a manchete: só as palavras que mudam se mexem; a caneta grifa depois ──
  const mancheteRef = useRef<HTMLHeadingElement>(null), dia7Ref = useRef<HTMLButtonElement>(null), leadRef = useRef<HTMLElement>(null);
  const palAntes = useRef<string[]>([]);
  const h = today.headline.h, extra = today.headline.extra;
  useLayoutEffect(() => {
    const m = mancheteRef.current; if (!m) return;
    const ps = [...m.querySelectorAll<HTMLElement>("[data-p]")], novas = ps.filter((s, j) => s.textContent !== palAntes.current[j]);
    palAntes.current = ps.map((s) => s.textContent ?? "");
    if (!reduzido()) novas.forEach((s, j) => s.animate([{ opacity: 0, transform: "translateY(.4em) rotate(3deg)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: j * 55, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
  }, [h]);

  // ── a comemoração: só quando a tacada acontece com a página aberta ──
  const tinhaTacada = useRef(today.progress.tacada);
  useEffect(() => {
    const agora = today.progress.tacada, antes = tinhaTacada.current; tinhaTacada.current = agora;
    if (!agora || antes || reduzido()) return;
    const lead = leadRef.current; lead?.classList.remove(styles.tremor); void lead?.offsetWidth; lead?.classList.add(styles.tremor);
    const folha = folhaRef.current, f = fotoCv.current; if (!folha || !f) return;
    const r = f.getBoundingClientRect(), b = folha.getBoundingClientRect(), cx = r.left - b.left + r.width * 0.42, cy = r.top - b.top + r.height * 0.5;
    for (let k = 0; k < 46; k++) {
      const d = document.createElement("i"), s = 4 + Math.random() * 10; d.className = styles.ponto;
      d.style.cssText = `left:${cx}px;top:${cy}px;width:${s}px;height:${s}px;background:${k % 4 ? "var(--preto)" : "var(--cinza)"}`;
      folha.appendChild(d);
      const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 280;
      d.animate([{ transform: "translate(-50%,-50%) scale(.4)", opacity: 1 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * v).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * v * 0.7 - 70).toFixed(0)}px)) scale(1)`, opacity: 1, offset: 0.5 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * v * 1.25).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * v * 0.7 + 160).toFixed(0)}px)) scale(.3)`, opacity: 0 }],
        { duration: 1300 + Math.random() * 600, delay: Math.random() * 140, easing: "cubic-bezier(.2,.7,.4,1)", fill: "backwards" }).onfinish = () => d.remove();
    }
  }, [today.progress.tacada]);

  // ── o boletim: foco forçado quando a matéria cita uma faixa ──
  const [forcado, setForcado] = useState<number | null>(null);
  // a faixa sob o mouse, na tira ou no boletim solto: as duas pontas acendem juntas
  const [mira, setMira] = useState<number | null>(null);
  // a faixa que falta: tocar no Spotify começa dela
  const proxima = today.progress.complete || !today.progress.heard.length ? 0 : Math.max(0, tracks.findIndex((_, i) => i > today.progress.last && !heardSet.has(i)) >= 0 ? tracks.findIndex((_, i) => i > today.progress.last && !heardSet.has(i)) : tracks.findIndex((_, i) => !heardSet.has(i)));
  const foco = forcado ?? mira ?? (playingIndex >= 0 ? playingIndex : today.progress.complete ? tracks.length - 1 : Math.max(0, tracks.findIndex((_, i) => i > today.progress.last && !heardSet.has(i)) >= 0 ? tracks.findIndex((_, i) => i > today.progress.last && !heardSet.has(i)) : tracks.findIndex((_, i) => !heardSet.has(i))));
  const notas = useMemo(() => new Map((today.story?.notas ?? []).map((n) => [n.faixa - 1, n.nota])), [today.story]);
  const tres = useMemo(() => new Set((today.story?.tres ?? []).map((t) => t.faixa - 1)), [today.story]);
  const lisRef = useRef<Array<HTMLLIElement | null>>([]);
  const [bolha, setBolha] = useState<{ i: number; left: number; top: number } | null>(null);
  const bolhaT = useRef(0);
  // a citação: a caneta circula o nome na matéria e a mesma faixa no boletim (ou abre a bolha, se o boletim está longe)
  const [citando, setCitando] = useState<{ i: number; el: HTMLElement; perto: boolean } | null>(null);
  const cita = useCallback((i: number, botao: HTMLElement) => {
    window.clearTimeout(bolhaT.current); setBolha(null); setCitando(null); setForcado(i);
    bolhaT.current = window.setTimeout(() => {
      const alvo = lisRef.current[i]?.querySelector("b"), pr = document.getElementById("classicos-prompter")?.getBoundingClientRect();
      const ar = alvo?.getBoundingClientRect(), br = botao.getBoundingClientRect();
      const perto = Boolean(ar && pr && ar.top >= pr.top && ar.bottom <= pr.bottom && Math.abs(ar.top - br.top) < 640 && ar.left > br.right);
      setCitando({ i, el: botao, perto });
      if (!perto && folhaRef.current) { const fol = folhaRef.current.getBoundingClientRect(); setBolha({ i, left: Math.max(8, Math.min(fol.width - 270, br.left - fol.left)), top: br.bottom - fol.top + 10 }); }
      bolhaT.current = window.setTimeout(() => { setCitando(null); setBolha(null); setForcado(null); }, 5200);
    }, reduzido() ? 0 : 420);
  }, []);
  useEffect(() => () => window.clearTimeout(bolhaT.current), []);

  // ── a caneta do app: grifo exato na manchete; na tacada, o círculo, o grito e o dia no calendário ──
  const fechou = today.progress.complete;
  const placarRef = useRef<HTMLDivElement>(null);
  // a tabela avisa quando troca de prateleira: a lombada de hoje pode ter mudado de lugar
  const [estante, setEstante] = useState(0);
  const draw = useCallback((origin: DOMRect): PenDrawing | null => {
    const gestures: TraceGesture[] = [], notes: PenNote[] = [], m = mancheteRef.current;
    if (m) {
      [...m.querySelectorAll<HTMLElement>("mark")].forEach((mark, k) => {
        const { lines, size } = textLines(mark, origin);
        if (lines.length) { const { strokes, width } = band(lines, size); gestures.push({ id: `grifo:${k}`, layer: "under", strokes, width, cap: "butt" }); }
      });
      const palavras = [...m.querySelectorAll<HTMLElement>("[data-p]")].map((el) => boxOf(el, origin));
      if (extra && palavras.length) {
        const left = Math.min(...palavras.map((b) => b.left)), top = Math.min(...palavras.map((b) => b.top));
        const caixa = { left, top, width: Math.max(...palavras.map((b) => b.left + b.width)) - left, height: Math.max(...palavras.map((b) => b.top + b.height)) - top };
        gestures.push({ id: "roda", layer: "over", strokes: [circle(caixa, `roda:${today.dayKey}`, 18)], width: 4, cap: "round" });
        notes.push({ id: "extra", gesture: "roda", text: "extra!", x: caixa.left + caixa.width * 0.86, y: caixa.top - 4, kind: "grito" });
        const dia = dia7Ref.current;
        if (dia) gestures.push({ id: "cal", layer: "over", strokes: [circle(boxOf(dia, origin), `cal:${today.dayKey}`, 5)], width: 2.6, cap: "round" });
      }
    }
    // o disco fechou: a caneta circula o placar, tacha o disco na estante e o carimbo desce
    const placar = placarRef.current;
    if (fechou && placar) gestures.push({ id: "placar", layer: "over", strokes: [circle(boxOf(placar, origin), `placar:${today.dayKey}:${today.slot}`, 9)], width: 2.6, cap: "round" });
    const lombada = fechou ? folhaRef.current?.querySelector<HTMLElement>(`[data-lomb="${today.album.key}"]`) : null;
    if (lombada) gestures.push({ id: "lombada", layer: "over", strokes: [circle(boxOf(lombada, origin), `lomb:${today.album.key}`, 7, { exponent: 4 })], width: 2.2, cap: "round" });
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
    if (citando?.el.isConnected) {
      const de = boxOf(citando.el, origin), alvo = lisRef.current[citando.i]?.querySelector("b");
      gestures.push({ id: `cita:${citando.i}`, layer: "over", strokes: [circle(de, `cita:${citando.i}`, 7)], width: 2.4, cap: "round" });
      if (citando.perto && alvo) gestures.push({ id: `alvo:${citando.i}`, layer: "over", strokes: [circle(boxOf(alvo, origin), `alvo:${citando.i}`, 7)], width: 2.4, cap: "round" });
    }
    return { gestures, wave: null, notes };
  }, [extra, citando, today.dayKey, today.slot, today.album.key, fechou]);
  // a manchete nova entra palavra por palavra: a caneta espera ela assentar.
  // A pose muda quando o disco fecha, a crítica sai ou a estante troca de prateleira: só o que mudou é desenhado
  const pen = usePen(folhaRef, draw, `${h}|${extra}|${citando ? citando.i : ""}|${fechou}|${today.review?.comment ?? ""}|${estante}`, { first: 700, settle: 520 });
  const sinal = useRef<ArrayLike<number> | null>(null);

  // ── a tira do disco: um bloco por faixa, do tamanho dela, enchendo de tinta ──
  const segsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const escalas = today.progress.breaks.map((b) => b.at);
  const escFeitas = useRef<Set<number> | null>(null);
  const escNovas = useMemo(() => { const antes = escFeitas.current; const novas = new Set(antes ? escalas.filter((i) => !antes.has(i)) : []); escFeitas.current = new Set(escalas); return novas; }, [escalas.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── o relógio de cada quadro: minutos do placar, teleprompter, a tira, o letreiro e a foto ──
  const relogioRef = useRef<HTMLSpanElement>(null), olRef = useRef<HTMLOListElement>(null), trilhoRef = useRef<HTMLDivElement>(null);
  // o letreiro para com o mouse em cima, pra dar pra ler
  const letreiroParado = useRef(false);
  const vivoTxtRef = useRef<HTMLSpanElement>(null), segTempoRef = useRef<HTMLSpanElement>(null);
  const fotoCv = useRef<HTMLCanvasElement>(null);
  const [minutos, setMinutos] = useState(Math.floor(today.progress.heardSec / 60));
  const quadroDados = useRef({ foco, playingIndex, tracks, total, completo: today.progress.complete, papel });
  quadroDados.current = { foco, playingIndex, tracks, total, completo: today.progress.complete, papel };
  const sujo = useRef(true);
  useEffect(() => { sujo.current = true; }, [capaPronta, papel, largura, today.progress.heardSec]);
  useEffect(() => {
    let raf = 0, ultimo = 0, promY = -40, off = 0;
    const vista = { vx: 345, ang: 0.5, k: 0, nit: 0, ult: 0 };
    const passo = (now: number) => {
      const d = quadroDados.current, dt = ultimo ? Math.min(64, now - ultimo) : 16, reduz = reduzido(); ultimo = now;
      const feito = feitoSeg();
      setMinutos((m) => (m === Math.floor(feito / 60) ? m : Math.floor(feito / 60)));
      if (relogioRef.current) relogioRef.current.textContent = `${mmss(feito)} de ${mmss(d.total)}`;
      // teleprompter
      const ol = olRef.current, li = lisRef.current[d.foco], pr = ol?.parentElement;
      // sem nada tocando, o boletim fica solto: o disco inteiro à vista, sem rolar por dentro
      if (ol && d.playingIndex < 0) { ol.style.transform = ""; promY = -40; }
      else if (ol && li && pr) {
        const ph = pr.clientHeight, alvo = Math.max(-34, Math.min(ol.offsetHeight - ph + 34, li.offsetTop + li.offsetHeight / 2 - ph / 2));
        promY += (alvo - promY) * (reduz ? 1 : Math.min(1, dt * 0.009)); ol.style.transform = `translateY(${(-promY).toFixed(1)}px)`;
      }
      const pos = posDe();
      // a faixa no ar enche de tinta no boletim e na tira
      if (d.playingIndex >= 0) {
        lisRef.current[d.playingIndex]?.style.setProperty("--p", pos.toFixed(3));
        segsRef.current[d.playingIndex]?.style.setProperty("--p", pos.toFixed(3));
        const t = d.tracks[d.playingIndex];
        if (segTempoRef.current && t) segTempoRef.current.textContent = `${mmss(t.durationSec * pos)} de ${mmss(t.durationSec)}`;
      }
      if (vivoTxtRef.current && d.playingIndex >= 0 && d.tracks[d.playingIndex]) { const t = d.tracks[d.playingIndex]; vivoTxtRef.current.textContent = `No ar: ${dois(d.playingIndex + 1)} ${t.name} · ${mmss(t.durationSec * pos)} de ${mmss(t.durationSec)}`; }
      // letreiro
      const tr = trilhoRef.current;
      if (tr && !reduz && !letreiroParado.current) { const larg = (tr.firstElementChild as HTMLElement | null)?.offsetWidth || 1; off -= dt * 0.055; if (off <= -larg) off += larg; tr.style.transform = `translateX(${off.toFixed(1)}px)`; }
      // foto: o disco sai da capa e gira quando toca; mais tinta conforme ouve; nítida no fim
      const foto = fotoRef.current, cv = fotoCv.current;
      if (foto && cv) {
        const vivo = d.playingIndex >= 0, aVx = vivo ? 470 : 345, aK = 0.5 + 0.5 * (feito / Math.max(1, d.total)), aNit = d.completo ? 1 : 0;
        let mexe = false;
        if (reduz) { vista.vx = aVx; vista.k = aK; vista.nit = aNit; }
        if (Math.abs(aVx - vista.vx) > 0.4) { vista.vx += (aVx - vista.vx) * Math.min(1, dt * 0.005); mexe = true; } else vista.vx = aVx;
        if (Math.abs(aK - vista.k) > 0.002) { vista.k += (aK - vista.k) * Math.min(1, dt * 0.004); mexe = true; }
        if (Math.abs(aNit - vista.nit) > 0.005) { vista.nit += Math.sign(aNit - vista.nit) * Math.min(Math.abs(aNit - vista.nit), dt / 1500); mexe = true; } else vista.nit = aNit;
        if (vivo && !reduz) { vista.ang += dt * 0.0042; mexe = true; }
        if ((mexe || sujo.current) && now - vista.ult >= 48) {
          vista.ult = now; sujo.current = false;
          foto.hoje(vista.vx, vista.ang);
          if (vista.nit > 0) foto.hojeAlta(vista.vx, vista.ang);
          imprime(cv, foto.baixa, vista.k, vista.nit, d.papel, foto.alta);
        }
      }
      raf = requestAnimationFrame(passo);
    };
    raf = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(raf);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── cartão de compartilhar ──
  const dlgRef = useRef<HTMLDialogElement>(null), cartaoRef = useRef<HTMLCanvasElement>(null);
  const virar = () => {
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

  const tempo = usePrevisao(view);
  const vivo = playingIndex >= 0;
  // a capa animada só na folha do dia: o arquivo não tem nada no ar
  const motion = leitura ? null : today.edition?.motion ?? null;
  const linhasTicker = leitura ? [
    `Edição de ${today.date}`, `Placar do dia: ${today.progress.heard.length} de ${tracks.length || "?"} faixas`,
    `${today.progress.breaks.length} ${today.progress.breaks.length === 1 ? "quebra" : "quebras"}`, `${today.album.title}, ${today.album.artist}, ${today.album.year}`,
  ] : [
    vivo ? "" : today.progress.complete ? `${today.album.title} terminou` : "",
    `Placar do dia: ${today.progress.heard.length} de ${tracks.length || "?"} faixas`, `Sequência: ${view.season.streak} ${view.season.streak === 1 ? "dia" : "dias"} seguidos`,
    ...(view.collections[0] ? [`${view.collections[0].name}: ${view.collections[0].complete} de ${view.collections[0].albums.length}`] : []),
    `Amanhã nas bancas: ${view.tomorrow.title}`,
  ];
  const partes = h.split("*");
  const style = { "--folha": papel } as CSSProperties;

  return (
    <div className={styles.wrap}>
      <main ref={folhaRef} className={styles.folha} style={style} data-noite={noite || undefined} aria-label={`O Clássico, edição de ${today.date}${leitura ? ", do arquivo" : ""}`}>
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
            <span><span className={styles.soCel}>Edição nº {today.editionNo} · </span>{today.slot > 0 && "2ª edição · "}{today.date}</span><span>Preço: {Math.max(1, Math.round(total / 60))} minutos</span>{leitura && <button type="button" className={styles.edicao2} onClick={cal.onHoje}>voltar pra hoje</button>}{!leitura && today.progress.heard.length === 0 && <button type="button" className={styles.edicao2} disabled={sorteando} onClick={onSortear}>{sorteando ? "sorteando…" : "outro disco"}</button>}{today.podeSegunda && <button type="button" className={styles.edicao2} disabled={puxando} onClick={onSegunda} title="Puxa pra hoje o disco de amanhã">{puxando ? "rodando…" : "2ª edição"}</button>}<button type="button" className={styles.edicao2} aria-pressed={noite} onClick={onEdicao}>{noite ? "edição do dia" : "edição da noite"}</button>
          </div>
          <div className={`${styles.ticker} ${styles.imprime}`} style={{ animationDelay: "200ms" }} aria-hidden="true">
            {/* o último pedido falhou: a folha na tela é a da última vez que deu certo, e isso tem que estar escrito */}
            <span className={`${styles.vivo} ${styles.caps}`} data-ao={(vivo && !semSinal) || undefined}>{leitura ? "do arquivo" : atualizando ? "atualizando…" : semSinal ? `sem sinal desde ${new Date(view.updatedAt).toTimeString().slice(0, 5)}` : vivo ? "ao vivo" : `atualizado às ${new Date(view.updatedAt).toTimeString().slice(0, 5)}`}</span>
            <div className={styles.corre} onMouseEnter={() => { letreiroParado.current = true; }} onMouseLeave={() => { letreiroParado.current = false; }}><div ref={trilhoRef} className={styles.trilho}>{[0, 1].map((g) => <div key={g}>{linhasTicker.map((l, i) => <span key={i} ref={i === 0 && g === 0 ? vivoTxtRef : undefined}>{l}</span>)}</div>)}</div></div>
          </div>

          {view.outra && <Edicoes view={view} onVer={onVer} rotulo={leitura ? `Edições de ${today.date}` : "Edições de hoje"} />}

          <div className={styles.grade}>
            <article ref={leadRef} className={`${styles.lead} ${styles.imprime}`} style={{ animationDelay: "260ms" }}>
              <div className={motion ? styles.comTelinha : undefined}>
                <div>
                  <span className={styles.chapeu}>{today.headline.chapeu}</span>
                  <h2 ref={mancheteRef} className={`${styles.manchete} ${extra ? styles.grande : ""}`} data-grifado={[...pen.started].some((id) => id.startsWith("grifo")) || undefined} aria-live="polite">
                    {partes.map((parte, j) => { const pal = parte.split(/(\s+)/).filter(Boolean).map((w, k) => (/^\s+$/.test(w) ? w : <span key={k} data-p className={styles.p}>{w}</span>)); return j % 2 ? <mark key={j}>{pal}</mark> : <span key={j}>{pal}</span>; })}
                  </h2>
                  <p className={styles.fina}>{today.headline.fina}</p>
                </div>
                {motion && <Telinha motion={motion} vivo={vivo} titulo={today.album.title} />}
              </div>
              <div className={styles.corpo}>
                <div>
                  <figure className={styles.foto}>
                    {fechou && <Carimbo albumKey={today.album.key} tacada={today.progress.tacada} />}
                    <canvas ref={fotoCv} role="img" aria-label={`Capa de ${today.album.title}, impressa ${Math.round((today.progress.heardSec / Math.max(1, total)) * 100)}%${vivo ? ", com o disco girando" : ""}`} />
                    <figcaption>{today.album.title}, {today.album.artist}, {today.album.year}.{today.edition?.sourceUrl && <> <a href={today.edition.sourceUrl} target="_blank" rel="noreferrer">Abrir no Apple Music</a></>}</figcaption>
                  </figure>
                  {today.spotify && <NoSpotify disco={today.spotify} slot={today.slot} conta={view.spotify} proxima={proxima} leitura={leitura} />}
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
              <section className={styles.linha} aria-label="A tira do disco">
                <h3 className={styles.rotulo}>{leitura ? "A tira do dia" : "A tira de hoje"} <span ref={relogioRef}>{mmss(today.progress.heardSec)} de {mmss(total)}</span></h3>
                <div className={styles.tira} role="img" aria-label={`${today.progress.heard.length} de ${tracks.length} faixas ouvidas${escalas.length ? `, ${escalas.length} ${escalas.length === 1 ? "quebra" : "quebras"}` : ""}`}>
                  {tracks.map((t, i) => (
                    <span key={i} ref={(el) => { segsRef.current[i] = el; }} className={styles.seg} style={{ flexGrow: t.durationSec, "--p": heardSet.has(i) ? 1 : 0 } as CSSProperties}
                      onMouseEnter={() => setMira(i)} onMouseLeave={() => setMira(null)} data-mira={mira === i || undefined}
                      data-ao={i === playingIndex || undefined} data-ok={heardSet.has(i) || undefined} data-cl={tres.has(i) || undefined} title={`${dois(i + 1)} ${t.name} · ${mmss(t.durationSec)}`}>
                      <b>{dois(i + 1)}</b>
                      {escalas.includes(i) && <svg className={escNovas.has(i) ? styles.novo : undefined} viewBox="0 0 12 60" preserveAspectRatio="none" aria-hidden="true"><path d="M5 2 L9 16 L3 30 L9 44 L5 58" stroke="#f3d31b" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" fill="none" vectorEffect="non-scaling-stroke" /></svg>}
                    </span>
                  ))}
                </div>
                <p className={styles.tiraPe}>
                  {vivo && tracks[playingIndex] ? <>no ar: <b>{dois(playingIndex + 1)} {tracks[playingIndex].name}</b>, <span ref={segTempoRef} /></> : null}
                </p>
              </section>
              {leitura ? today.review && <Critica key={today.album.key} albumKey={today.album.key} title={today.album.title} review={today.review} onSalvar={onAvaliar} soLer />
                : (today.progress.complete || today.review) && <Critica key={today.album.key} albumKey={today.album.key} title={today.album.title} review={today.review} onSalvar={onAvaliar} />}
            </article>

            <aside className={`${styles.lateral} ${styles.imprime}`} style={{ animationDelay: "340ms" }}>
              <section><h2>Boletim das faixas</h2>
                <div className={styles.prompter} id="classicos-prompter" data-solto={!vivo || undefined}><ol ref={olRef} aria-label={`Faixas de ${today.album.title}`}>
                  {tracks.map((t, i) => { const ao = i === playingIndex, ok = heardSet.has(i); return (
                    <li key={i} ref={(el) => { lisRef.current[i] = el; }} className={styles.fx} data-foco={i === foco || undefined}
                      onMouseEnter={vivo ? undefined : () => setMira(i)} onMouseLeave={vivo ? undefined : () => setMira(null)} data-ao={ao || undefined} data-ok={ok || undefined}>
                      <span className={styles.fxN}>{dois(i + 1)}</span>
                      <span className={styles.fxT}><b>{t.name}</b>{tres.has(i) && <span className={styles.cl}>não perde</span>}{notas.get(i) && <small>{notas.get(i)}</small>}</span>
                      <span className={styles.fxD}>{ao ? <span className={styles.fxS}>no ar</span> : ok && <span className={styles.fxS} role="img" aria-label="ouvida">✓</span>}{mmss(t.durationSec)}</span>
                    </li>); })}
                </ol></div>
              </section>
              <section><h2>Placar do dia</h2>
                <div className={styles.placar}>
                  <div ref={placarRef} role="img" aria-label={`${today.progress.heard.length} de ${tracks.length} faixas`}><span className={styles.g}><Conta value={today.progress.heard.length} /><span className={styles.de}>/{tracks.length}</span></span><small>faixas</small></div>
                  <div role="img" aria-label={`${minutos} minutos`}><span className={styles.g}><Conta value={minutos} /><span className={styles.de}>′</span></span><small>minutos</small></div>
                  <div role="img" aria-label={`${today.progress.breaks.length} quebras`}><span className={styles.g}><Conta value={today.progress.breaks.length} /></span><small>quebras</small></div>
                </div>
                {!leitura && <div className={styles.temporada}>
                  <div><Risquinhos dias={view.season.streak} hoje={today.progress.heard.length > 0} /><b>{view.season.streak}</b><span>{view.season.streak === 1 ? "dia seguido" : "dias seguidos"}</span></div>
                  <div><b>{view.season.complete}</b><span>discos inteiros</span></div>
                  <div><b>{view.season.tacadas}</b><span>de uma tacada</span></div>
                </div>}
              </section>
              <section><Calendario month={view.month} papel={papel} marcaRef={dia7Ref} aberto={today.dayKey} q={leitura ? 0 : today.slot > 0 ? 1 : feitoSeg() / Math.max(1, total)} cal={cal} /></section>
              {!leitura && <button type="button" className={styles.fb} onClick={virar}>virar cartão</button>}
            </aside>
          </div>

          {leitura ? <div className={styles.bancas}>
            <p>Edição de {today.date}, guardada como o dia terminou.</p>
            <button type="button" className={styles.fb} onClick={cal.onHoje}>voltar pra edição de hoje</button>
          </div> : <>
          <Tabela view={view} onTroca={() => setEstante((n) => n + 1)} />
          <Pilha view={view} noite={noite} hojeQ={today.progress.heardSec / Math.max(1, total)} onVer={onVer} onAbrir={cal.onAbrir} />

          <div className={styles.bancas}>
            <p>Amanhã nas bancas: {view.tomorrow.title}, {view.tomorrow.artist}</p>
            <div className={styles.grupo} role="group" aria-label="Caderno de amanhã">
              <span className={styles.caps} style={{ color: "var(--cinza)" }}>caderno de amanhã</span>
              {CLASSIC_GENRES.map((g) => <button key={g} type="button" className={styles.fb} aria-pressed={view.today.nextGenre === g} onClick={() => onGenre(g)}>{GENRE_LABEL[g]}</button>)}
            </div>
            {/* a 2ª edição é de hoje: fica numa caixa à parte do amanhã, e diz qual disco ela puxa */}
            {today.podeSegunda && <div className={styles.segunda}><span><b>2ª edição de hoje.</b> {today.album.title} fechou: {view.tomorrow.title} não precisa esperar até amanhã.</span><button type="button" className={styles.fb} disabled={puxando} onClick={onSegunda}>{puxando ? "rodando…" : `rodar ${view.tomorrow.title} hoje`}</button></div>}
          </div>
          </>}
        </div>
        <PenLayer pen={pen} signal={sinal} reduced={reduzido()} />
        {bolha && tracks[bolha.i] && <div className={styles.bolha} style={{ left: bolha.left, top: bolha.top }} role="status"><b>faixa {dois(bolha.i + 1)} · {mmss(tracks[bolha.i].durationSec)} · {heardSet.has(bolha.i) ? "ouvida" : playingIndex === bolha.i ? "no ar" : "ainda não"}</b>{notas.get(bolha.i) ?? tracks[bolha.i].name}</div>}
      </main>
      <dialog ref={dlgRef} className={styles.dlg} aria-labelledby="classicos-dlg">
        <canvas ref={cartaoRef} width={1080} height={1350} role="img" aria-label="A primeira página de hoje como cartão" />
        <div className={styles.pe}><span id="classicos-dlg">A primeira página de hoje</span><span style={{ display: "flex", gap: 8 }}><button type="button" onClick={() => void compartilhar()}>mandar</button><button type="button" onClick={() => dlgRef.current?.close()}>fechar</button></span></div>
      </dialog>
    </div>
  );
}

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

/**
 * O carimbo de quem fechou o disco: desce na foto com o tranco de mola e
 * assenta torto, sempre do mesmo jeito pro mesmo disco. Na tacada, é a
 * tacada que ele carimba.
 */
function Carimbo({ albumKey, tacada }: { albumKey: string; tacada: boolean }) {
  const giro = useMemo(() => { const r = seeded(`carimbo:${albumKey}`); return (r() - 0.5) * 16; }, [albumKey]);
  return <span className={styles.carimbo} data-tacada={tacada || undefined} style={{ "--giro": `${giro.toFixed(1)}deg` } as CSSProperties} aria-hidden="true">
    {tacada ? "de uma tacada" : "fechado"}
  </span>;
}

/** O nome do jornal ocupa o espaço entre as orelhas. */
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

/** A chave AAAA-MM de um mês do calendário. */
const chaveDoMes = (m: { year: number; month: number }) => `${m.year}-${dois(m.month)}`;
const outroMes = (chave: string, delta: number) => { const [y, m] = chave.split("-").map(Number), t = y * 12 + (m - 1) + delta; return `${Math.floor(t / 12)}-${dois((t % 12) + 1)}`; };

/**
 * O mês em capas: cada dia com edição abre aquela folha, só pra ler; as setas
 * voltam até o mês da primeira edição. O dia aberto ganha o contorno da caneta.
 */
function Calendario({ month, papel, marcaRef, aberto, q, cal }: { month: ClassicMonth; papel: string; marcaRef: React.RefObject<HTMLButtonElement | null>; aberto: string; q: number; cal: Navega }) {
  const { year, days, hoje, primeiro } = month;
  const chave = chaveDoMes(month), deHoje = hoje.slice(0, 7);
  const primeiroDia = new Date(Date.UTC(year, month.month - 1, 1)).getUTCDay(), total = new Date(Date.UTC(year, month.month, 0)).getUTCDate();
  const porDia = new Map(days.map((d) => [d.day, d]));
  const nome = `${MESES[month.month - 1]}${year !== Number(hoje.slice(0, 4)) ? ` de ${year}` : ""}`;
  // de que lado o mês novo entra: o da seta apertada
  const antes = useRef(chave), dir = useRef(0);
  if (antes.current !== chave) { dir.current = chave > antes.current ? 1 : -1; antes.current = chave; }
  return <>
    <h2 className={styles.calTopo}>
      <button type="button" className={styles.calSeta} disabled={chave <= primeiro || cal.virando} onClick={() => cal.onMes(outroMes(chave, -1))} aria-label="Mês anterior">‹</button>
      <span aria-live="polite">{nome} em capas</span>
      <button type="button" className={styles.calSeta} disabled={chave >= deHoje || cal.virando} onClick={() => cal.onMes(outroMes(chave, 1))} aria-label="Próximo mês">›</button>
    </h2>
    <div key={chave} className={styles.cal} data-virando={cal.virando || undefined} data-dir={dir.current || undefined}>
      {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i} className={styles.sem}>{d}</span>)}
      {Array.from({ length: primeiroDia }, (_, i) => <span key={`b${i}`} />)}
      {Array.from({ length: total }, (_, i) => {
        const d = i + 1, dayKey = `${chave}-${dois(d)}`, item = porDia.get(d), ehHoje = dayKey === hoje, ehAberto = dayKey === aberto;
        if (!item) return <div key={d} className={styles.dia} data-futuro={dayKey > hoje || undefined}><span className={styles.dn}>{d}</span></div>;
        const capa = coverProxyUrl(item.artworkUrl), cheio = item.state === "tacada" || item.state === "inteiro";
        const titulo = `${d}: ${item.title}${item.state ? ` (${estadoTexto(item.state)})` : ""}${item.segunda ? ", e a 2ª edição" : ""}`;
        return <button key={d} type="button" ref={ehAberto ? marcaRef : undefined} className={styles.dia} data-c data-meio={!cheio && !ehHoje && !ehAberto ? true : undefined} data-hoje={ehHoje || undefined} data-aberto={(ehAberto && !ehHoje) || undefined}
          data-abrindo={cal.abrindo === dayKey || undefined} aria-current={ehAberto ? "date" : undefined} aria-label={ehHoje ? `${titulo}, hoje` : `Abrir a edição de ${titulo}`}
          style={{ backgroundImage: capa ? `url("${capa}")` : undefined, backgroundColor: capa ? undefined : "#2a2824", "--q": `${Math.round(q * 100)}%`, "--folha": papel } as CSSProperties}
          title={titulo} onClick={() => (ehHoje ? cal.onHoje() : cal.onAbrir(dayKey))}>
          <span className={styles.dn}>{d}</span><b>{item.title}</b>
          {item.state && typeof item.state === "object" ? <i className={styles.q}>{item.state.heard}/{item.state.total}</i> : item.segunda && <i className={styles.q}>+1</i>}
          {item.state === "tacada" && !ehAberto && <svg viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true"><path d={roda(20, 20, 18.5, 18.5, d)} fill="none" stroke="#f3d31b" strokeWidth="3.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>}
        </button>;
      })}
    </div>
    {cal.naoVirou && <p className={styles.aviso} role="status">{MESES[Number(cal.naoVirou.slice(5, 7)) - 1]} de {cal.naoVirou.slice(0, 4)} não abriu agora. Tenta de novo em instantes.</p>}
    {cal.naoAbriu && <p className={styles.aviso} role="status">A edição de {dois(Number(cal.naoAbriu.slice(8)))}/{cal.naoAbriu.slice(5, 7)} não abriu agora. Tenta de novo em instantes.</p>}
  </>;
}

type Prateleira = CollectionShelf | "andamento";

/** A tabela das coleções, em prateleiras, com a estante de lombadas; quem sobe de posição desliza pro lugar novo. */
function Tabela({ view, onTroca }: { view: ClassicsView; onTroca: () => void }) {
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
          <td><span className={styles.estante}>{c.albums.map((a) => <Lombada key={a.key} albumKey={a.key} titulo={a.title} capa={a.artworkUrl} state={a.state} tique={a.state === "tacada" ? tique : null} />)}</span></td>
        </tr>); })}</tbody></table></div>
  </section>;
}

/** Uma lombada: enche na cor da capa conforme o disco foi ouvido. */
function Lombada({ albumKey, titulo, capa, state, tique }: { albumKey: string; titulo: string; capa: string | null; state: AlbumState; tique: ReactNode }) {
  const [cor, setCor] = useState<string | null>(null);
  useEffect(() => { let alive = true; void carrega(coverProxyUrl(capa)).then((img) => { if (alive && img) setCor(tintaDe(readTint(img))); }); return () => { alive = false; }; }, [capa]);
  const q = frac(state);
  return <span className={styles.lomb} data-lomb={albumKey} data-nada={q ? undefined : true} style={{ "--c": cor ?? "#3a3732", "--q": `${Math.round(q * 100)}%` } as CSSProperties} title={`${titulo}${state ? `: ${estadoTexto(state)}` : ""}`}>{tique}</span>;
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
  linhas.forEach((ln, li) => { let xx = M + rec; const yy = y0 + lh * (li + 1) - lh * 0.12; ln.forEach((pw) => {
    if (pw.m) { x.save(); x.strokeStyle = "#f3d31b"; x.globalAlpha = 0.92; x.lineCap = "round"; x.lineWidth = tam * 0.46; x.beginPath(); x.moveTo(xx - 6, yy - tam * 0.3); x.lineTo(xx + pw.ww + 6, yy - tam * 0.34); x.stroke(); x.restore(); }
    x.textAlign = "left"; x.fillText(pw.w, xx, yy); caixas.push({ x: xx, y: yy - tam * 0.74, w: pw.ww, h: tam * 0.76 }); xx += pw.ww + sp; }); });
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
