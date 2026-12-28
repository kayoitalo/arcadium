"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { AnimatePresence, MotionConfig, motion, useMotionValue } from "framer-motion";
import { usePapel } from "./papel";
import { coverProxyUrl } from "@/lib/cover";
import { readTint } from "@/lib/cover-tint";
import { privateFetch } from "@/lib/http/private-fetch";
import { type ClassicMonth, type ClassicsView } from "@/modules/classics/application/classics-view";
import { fechouNaOrdem } from "@/modules/classics/domain/progress";
import { CLASSIC_GENRES, GENRE_LABEL, type ClassicGenre } from "@/modules/classics/domain/catalog";
import { seloDoLado } from "@/modules/classics/domain/edicoes-originais";
import { PenLayer } from "@/components/amigo/fala";
import { band, circle, seeded } from "@/components/amigo/gestures";
import { textLines } from "@/components/amigo/measure";
import type { TraceGesture } from "@/components/amigo/trace";
import { usePen, type PenDrawing, type PenNote } from "@/components/amigo/use-pen";
import { Conta } from "./conta";
import { FotoDoDia, capaTipografica, carrega, folhaDe, type Fonte } from "./foto";
import { previsaoDoDia } from "@/modules/classics/domain/previsao";
import { Ceu } from "./ceu";
import { buscaNoSpotify, useNoAr } from "./no-spotify";
import { Boletim } from "./boletim";
import { CapaEstudio } from "./capa-estudio";
import { CartaoMes, MESES, chaveDoMes, type Navega } from "./cartao-mes";
import { Carimbo, Contracapa, FichaTecnica, Filtros, Roda, VersoReal, dois, familia, linhasDaFicha, mmss, reduzido } from "./kit";
import { entregaNaPorta, guardarFolha, lerFolha } from "./chegada";
import { Espera } from "./espera";
import { CURTA, prensa } from "./prensa";
import { acompanha, capaPronta, corta, criaVoo, fundoAte, largaVoo, pegaVoo, preCarrega, soltaCapa, temVoo, voa, type Caixa } from "./voo";
import { preparaEstante } from "./previa-estante";
import { Visor } from "./visor";
import type { SalvaCritica } from "./critica";
import { Critica, Devolver, Edicoes, Ganchos, Masthead, Citado, Pilha, Risquinhos, Tabela, Vitrola } from "./jornal-partes";
import { desenhaCartao } from "./cartao-do-dia";
import styles from "./jornal.module.css";
import { useAmigo, useVisita } from "@/components/layout/visita";
import { useRouter } from "next/navigation";
import { Guia } from "./guia";
import { newsreader } from "./letra";

/** O título dos destaques: três na maioria dos discos, menos quando o disco tem uma ou duas faixas. */
const naoPerde = (n: number) => (n === 1 ? "A que tu não pode perder" : n === 2 ? "As duas que tu não pode perder" : "As três que tu não pode perder");
/** Depois que o disco fecha, as que não dava pra perder já foram ouvidas: o título conta isso. */
const fizeram = (n: number) => (n === 1 ? "A que fez o disco" : n === 2 ? "As duas que fizeram o disco" : "As três que fizeram o disco");

/**
 * Como a folha entra na mesa: `rasgo` vindo da espera escura (a edição chegou da gráfica agora),
 * `prensa` curta com a folha que já estava guardada (recarga, volta pra aba), `volta` com a capa
 * vindo da Sala pro buraco dela, e `nenhuma` pra folha de baixo do monte, já inteira, na troca de edição.
 */
type Abertura = "rasgo" | "prensa" | "volta" | "nenhuma";

/** A aba dos clássicos: busca o jornal do dia uma vez, a cada entrada na aba ou recarga da página; sem ficar perguntando de novo. */
export function Jornal({ abrirEm }: { abrirEm?: { dayKey: string; slot?: number } } = {}) {
  // o amigo convidado: sem cadernos escolhidos, a primeira coisa é o guia de entrada
  const amigo = useAmigo();
  const router = useRouter();
  const [guia, setGuia] = useState<"entrada" | "trocar" | null>(amigo && !amigo.cadernos.length ? "entrada" : null);
  const [view, setView] = useState<ClassicsView | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  // a folha guardada neste aparelho está na tela enquanto a de agora não chega
  const [doCache, setDoCache] = useState(false);
  // a espera escura: na tela até a edição chegar; `rasga` é ela rasgando por cima da folha que chegou
  const [espera, setEspera] = useState<"tela" | "rasga" | null>("tela");

  // a última folha do dia, guardada: volta pra aba e ela já está ali, sem espera. Antes de pintar, pra espera não piscar
  useLayoutEffect(() => {
    const guardada = lerFolha(amigo !== null);
    if (guardada) { setView((atual) => atual ?? guardada); setDoCache(true); setEspera(null); }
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

  // outro disco hoje: uma vez por dia, e o servidor só troca se o de hoje ainda não começou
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
  const avaliar = useCallback<SalvaCritica>((albumKey, critica, volta) =>
    carregar({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "REVIEW", albumKey, ...critica, volta }) }), [carregar]);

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
  // "ouvi distraído": devolve o disco pra fila (ou desfaz); numa edição antiga, a folha aberta acompanha
  const devolver = useCallback(async (albumKey: string, devolvido: boolean) => {
    const ok = await carregar({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "DEVOLVER", albumKey, devolvido }) });
    if (ok) setAntiga((atual) => (atual ? { ...atual, edicoes: atual.edicoes.map((e) => (e.album.key === albumKey ? { ...e, devolvido } : e)) } : atual));
    return ok;
  }, [carregar]);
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
  // veio do calendário do histórico: a folha já abre na edição daquele dia, uma vez só
  const pedida = useRef(abrirEm);
  useEffect(() => {
    if (!view || !pedida.current) return;
    const { dayKey, slot } = pedida.current;
    pedida.current = undefined;
    void abrir(dayKey, slot);
  }, [view, abrir]);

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

  // a primeira folha da visita entra do jeito dela; as outras já estavam no monte, por baixo, inteiras.
  // Guarda a chave e o jeito dela; trocada a folha uma vez, nenhuma outra entra
  const chave = mostrada ? `${antiga !== null ? "arq" : "hoje"}-${mostrada.today.dayKey}-${mostrada.today.slot}` : null;
  const [primeira, setPrimeira] = useState<{ chave: string; abertura: Abertura } | null>(null);
  if (chave && primeira === null) setPrimeira({ chave, abertura: espera ? "rasgo" : temVoo("jornal") ? "volta" : "prensa" });
  else if (chave && primeira && primeira.chave && chave !== primeira.chave) setPrimeira({ chave: "", abertura: "nenhuma" });
  // a edição chegou com a espera na tela: ela rasga por cima da folha
  if (mostrada && espera === "tela") setEspera("rasga");
  const abertura: Abertura = chave && primeira?.chave === chave ? primeira.abertura : "nenhuma";

  if (amigo && guia) return <Guia primeiraVez={guia === "entrada"} onFechar={guia === "trocar" ? () => setGuia(null) : undefined}
    onPronto={() => { setGuia(null); setView(null); setEspera("tela"); setPrimeira(null); void carregar(); router.refresh(); topo(); }} />;
  const leitura = antiga !== null;
  // a mesa: a espera escura enquanto o jornal não sai; depois, a folha de cima do monte.
  // Uma folha por edição: trocar de disco puxa a de cima e mostra a de baixo, sem herdar a festa da outra
  // com a 2ª edição na rua, a 1ª já fechou a conta: o "ouvi" é só da mais nova
  const marcavel = mostrada && !(mostrada.outra && mostrada.outra.slot > mostrada.today.slot);
  return <div className={`${styles.mesa} ${newsreader.variable}`}>
    {espera && <Espera erro={mostrada ? null : erro} chegou={espera === "rasga"} onRasgou={() => setEspera(null)} />}
    <AnimatePresence initial={false}>{mostrada && <Folha key={chave} abertura={abertura} view={mostrada} leitura={leitura} onVer={ver} semSinal={!leitura && (erro !== null || mostrada.liveDown)} atualizando={!leitura && doCache && erro === null} onGenre={escolher} noite={noite} onEdicao={virarEdicao} onSortear={sortear} sorteando={sorteando} onSegunda={segunda} puxando={puxando} onAvaliar={avaliar} onDevolver={devolver} onRecarregar={recarregar}
    onOuvi={amigo && marcavel ? ouvir : undefined} onCadernos={amigo ? () => { setGuia("trocar"); topo(); } : undefined}
    cal={{ onAbrir: (dayKey, slot) => void abrir(dayKey, slot), onMes: (chave) => void irMes(chave), onHoje: voltarHoje, abrindo, virando, naoAbriu, naoVirou }} />}</AnimatePresence>
  </div>;
}


const EDICAO_KEY = "arcadium:classicos:edicao";

/**
 * Onde a capa vai ficar na Sala, estimado pelas mesmas contas do CSS dela (`.palco`):
 * a capa já voa pra perto, e a Sala, quando abre, corrige o pouso pro lugar exato.
 */
function capaNaSala(topo: number): Caixa {
  const vw = window.innerWidth, vh = window.innerHeight;
  const lado = Math.min(vh * 0.5, vw * 0.72, Math.max(260, vh - topo - 390));
  const legenda = Math.min(150, Math.max(116, vh * 0.15)), nav = 48, base = 120;
  const sobra = vh - topo - nav - base - lado - vh * 0.04 - legenda;
  return { left: (vw - lado) / 2, top: topo + nav + Math.max(0, sobra / 2) + vh * 0.02, width: lado, height: lado };
}

/** A previsão da orelha: frases do estilo do disco, uma de cada vez, trocando sozinhas. */
const PREVISAO_MS = 7_000;
function usePrevisao(view: ClassicsView) {
  const { progress, dayKey, album } = view.today, naOrdem = fechouNaOrdem(progress);
  const frases = useMemo(() => previsaoDoDia(album.genreKey, dayKey, { naOrdem, quebras: progress.breaks.length, intervalos: progress.intervalos?.length ?? 0 }),
    [album.genreKey, dayKey, naOrdem, progress.breaks.length, progress.intervalos?.length]);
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


/** A folha: a edição de hoje, ou uma que passou (`leitura`), com o mesmo papel e sem o que só vale pra hoje. */
function Folha({ abertura, view, leitura, cal, onVer, semSinal, atualizando, onGenre, noite, onEdicao, onSortear, sorteando, onSegunda, puxando, onAvaliar, onDevolver, onRecarregar, onOuvi, onCadernos }: { abertura: Abertura; view: ClassicsView; leitura: boolean; cal: Navega; onVer: (slot: number) => void; semSinal: boolean; atualizando: boolean; onGenre: (genre: ClassicGenre) => void; noite: boolean; onEdicao: () => void; onSortear: () => void; sorteando: boolean; onSegunda: () => void; puxando: boolean; onAvaliar: SalvaCritica; onDevolver: (albumKey: string, devolvido: boolean) => Promise<boolean>; onRecarregar: () => void; onOuvi?: (faixas: number[], marcada: boolean) => Promise<boolean>; onCadernos?: () => void }) {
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

  // ── a folha na mesa: o vinco, a luz que anda com o mouse e a saída puxada pro lado ──
  const papelFisico = usePapel(folhaRef);
  const { folhaCtl } = papelFisico;
  const wrapRef = useRef<HTMLDivElement>(null);
  // a folha de baixo do monte, e a que volta da Sala, aparecem prontas: os números param no valor
  const parada = abertura === "nenhuma" || abertura === "volta";
  // assentada: a folha terminou de entrar. Quem mede o papel (a caneta) mede de novo aqui
  const [assentou, setAssentou] = useState(abertura === "nenhuma");
  // a capa saiu pra Sala (ou ainda está voltando dela): o buraco fica no lugar
  const [recortada, setRecortada] = useState(abertura === "volta");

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
    // a manchete que nasce com a folha é da prensa; aqui, só a que muda com a página aberta
    const primeira = !palAntes.current.length;
    palAntes.current = ps.map((s) => s.textContent ?? "");
    if (primeira || reduzido()) return;
    // a palavra nova sobe da linha dela, pela mesma fresta da prensa
    novas.forEach((s, j) => s.animate([{ transform: "translateY(100%)", clipPath: "inset(-30% -8% 100% -8%)" }, { transform: "none", clipPath: "inset(-30% -8% -10% -8%)" }], { duration: 420, delay: j * 55, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
  }, [h]);

  // ── a entrada na mesa: a prensa imprime a primeira tela; voltando da Sala, a folha sobe e a capa cai no buraco ──
  useLayoutEffect(() => {
    const folha = folhaRef.current, wrap = wrapRef.current;
    if (!folha || !wrap || abertura === "nenhuma") return;
    let vivo = true;
    const assenta = () => { if (vivo) setAssentou(true); };
    if (abertura !== "volta") {
      if (reduzido()) { assenta(); return; }
      // vindo do rasgo, a prensa começa quando o texto da espera sai e a fenda abre
      const impressao = prensa(folha, abertura === "rasgo" ? { a0: 160, r: 0.7 } : { r: 0.5, partes: CURTA });
      void impressao.fim.then((inteira) => { if (inteira) assenta(); });
      return () => { vivo = false; impressao.para(); };
    }
    const arte = capaRef.current?.querySelector<HTMLElement>("[data-arte]");
    if (!arte || !pegaVoo("jornal") || reduzido()) { largaVoo(); setRecortada(false); assenta(); return; }
    // a folha começa embaixo da tela, com o buraco da capa; o fundo da sala cobre o que ela ainda não alcançou
    const dy = window.innerHeight - wrap.getBoundingClientRect().top + 80;
    wrap.style.transform = `translateY(${dy}px)`;
    let para = () => {};
    const raf = requestAnimationFrame(() => {
      const r = arte.getBoundingClientRect();
      const alvo = { left: r.left, top: r.top - dy, width: r.width, height: r.height };
      const ret = Number(getComputedStyle(capaRef.current?.querySelector("[data-reticula]") ?? arte).opacity) || 0;
      para = acompanha(wrap);
      wrap.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: 560, easing: "cubic-bezier(.15,.7,.25,1)" });
      wrap.style.transform = "";
      void voa(alvo, 640, { reticula: ret }).then(() => {
        para();
        if (!vivo) return;
        // encaixou: o buraco é a capa de novo
        flushSync(() => setRecortada(false));
        largaVoo(); assenta();
      });
    });
    return () => { vivo = false; cancelAnimationFrame(raf); para(); wrap.style.transform = ""; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── o fechamento: o carimbo bate e a folha sente o golpe, só quando fecha com a página aberta ──
  const fechou = today.progress.complete;
  const fechouAgora = useRef(false), tinhaFechado = useRef(fechou);
  if (fechou && !tinhaFechado.current) fechouAgora.current = true;
  tinhaFechado.current = fechou;
  const bate = useCallback(() => {
    if (!fechouAgora.current || reduzido()) return;
    fechouAgora.current = false;
    void folhaCtl.start({ x: [0, -7, 6, -3, 1, 0], y: [0, 3, -2, 1, 0], rotate: [0, -0.25, 0.18, 0], transition: { type: "spring", stiffness: 520, damping: 14, duration: 0.42 } });
  }, [folhaCtl]);

  // ── a comemoração: quando o disco fecha inteiro e na ordem com a página aberta, com ou sem intervalo ──
  const naOrdem = fechouNaOrdem(today.progress);
  const estavaNaOrdem = useRef(naOrdem);
  useEffect(() => {
    const antes = estavaNaOrdem.current; estavaNaOrdem.current = naOrdem;
    if (!naOrdem || antes || reduzido()) return;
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
  }, [naOrdem]);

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
  // a folha que entra espera a prensa (ou a capa pousar) antes da caneta
  const pen = usePen(folhaRef, draw, `${h}|${extra}|${citando ? citando.i : ""}|${today.review?.comment ?? ""}|${estante}|${noite}`, { first: abertura === "rasgo" ? 1100 : abertura === "volta" ? 1000 : 700, settle: 520 });
  const sinal = useRef<ArrayLike<number> | null>(null);
  // regra 2: o bloco da manchete (ou da crítica) mudou de tamanho sem a folha mudar: mede de novo
  const remede = pen.measure;
  // a folha que chegou assentou na mesa: o que a caneta mediu no ar vale de novo, já no lugar
  useEffect(() => { if (assentou && abertura !== "nenhuma") remede(true); }, [assentou, abertura, remede]);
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
      ficha={[["Gênero", today.album.genre], ["Faixas", String(tracks.length)], ["Duração", mmss(total)], ["Edição", originais?.edicao ?? today.edition?.albumName ?? today.album.title], ...linhasDaFicha(today.creditos).slice(0, 3)]} />} />;
  const rotulo = tint ? `rgb(${tint.split(" ").join(",")})` : "#c9a33a";

  // ── a sala: a capa é recortada do papel e voa pro lugar dela na Sala; a folha afunda ──
  const router = useRouter();
  const salaHref = leitura ? `/classicos/sala?dia=${today.dayKey}&slot=${today.slot}` : `/classicos/sala${today.slot > 0 ? "?slot=1" : ""}`;
  const indo = useRef(false);
  const entrar = () => {
    if (indo.current) return;
    // a folha de hoje vai junto: a sala abre com ela na mão, sem carregar de novo no escuro
    if (!leitura) entregaNaPorta(view);
    const arte = capaRef.current?.querySelector<HTMLElement>("[data-arte]"), wrap = wrapRef.current;
    // com a capa virada, ou com menos movimento, a sala só abre
    if (reduzido() || virada || !arte || !wrap) { router.push(salaHref); return; }
    indo.current = true;
    // se a passagem quebrar no meio (a aba some, o voo é tirado), a sala abre do mesmo jeito e o papel volta inteiro
    void recorta(arte, wrap).catch(() => {
      largaVoo(); setRecortada(false);
      wrap.getAnimations().forEach((a) => a.cancel());
      indo.current = false;
      router.push(salaHref);
    });
  };
  const recorta = async (arte: HTMLElement, wrap: HTMLDivElement) => {
    router.prefetch(salaHref);
    // a Sala mostra a capa da edição original quando tem: vem carregada no voo, pra trocar no ar sem piscar
    const naSala = coverProxyUrl(originais?.frente ?? today.edition?.artworkUrl);
    void preCarrega(naSala);
    const de = arte.getBoundingClientRect(), topoTela = wrap.getBoundingClientRect().top;
    const topoPagina = (wrap.parentElement?.getBoundingClientRect().top ?? 0) + window.scrollY;
    const ret = Number(getComputedStyle(capaRef.current?.querySelector("[data-reticula]") ?? arte).opacity) || 0;
    criaVoo({ sentido: "sala", de, src: capa, para: naSala, cor: tint ? `rgb(${tint.split(" ").join(",")})` : null, reticula: ret, topo: Math.max(0, topoTela), prazo: 6000 });
    // a tesoura passa em volta da capa; ela sai do papel e deixa o buraco
    await Promise.all([corta(260), capaPronta(400)]);
    flushSync(() => setRecortada(true));
    soltaCapa();
    // a folha afunda pra fora da tela; o fundo da sala ocupa o que ela desocupa
    const para = acompanha(wrap);
    const fundo = window.innerHeight - topoTela + 80;
    const afunda = wrap.animate([{ transform: "none" }, { transform: `translateY(${fundo}px) rotate(4deg)` }], { duration: 460, easing: "cubic-bezier(.5,0,.9,.4)", fill: "forwards" });
    void voa(capaNaSala(Math.max(0, topoPagina - window.scrollY)), 650);
    await afunda.finished.catch(() => {});
    para(); fundoAte(null);
    router.push(salaHref);
  };

  const tempo = usePrevisao(view);
  const vivo = playingIndex >= 0;
  const { semana } = view.season;
  const quebras = today.progress.breaks.length;
  const linhasTicker = leitura ? [
    `Edição de ${today.date}`, `Placar do dia: ${today.progress.heard.length} de ${tracks.length || "?"} faixas`,
    `${quebras} ${quebras === 1 ? "quebra" : "quebras"}`, `${today.album.title}, ${today.album.artist}, ${today.album.year}`,
  ] : [
    vivo ? "" : today.progress.complete ? `${today.album.title} terminou` : "",
    `Placar do dia: ${today.progress.heard.length} de ${tracks.length || "?"} faixas`, `Na semana: ${semana.inteiros} ${semana.inteiros === 1 ? "disco inteiro" : "discos inteiros"}`,
    ...(view.collections[0] ? [`${view.collections[0].name}: ${view.collections[0].complete} de ${view.collections[0].albums.length}`] : []),
    `Amanhã nas bancas: ${view.tomorrow.title}`,
  ];
  const partes = h.split("*");
  const style = { "--folha": papel, "--dobra": `${papelFisico.dobra}px` } as CSSProperties;
  const dataCurta = `${Number(today.dayKey.slice(8))} · ${MESES[Number(today.dayKey.slice(5, 7)) - 1].slice(0, 3).toLowerCase()} · ${today.dayKey.slice(0, 4)}`;
  const giroCarimbo = useMemo(() => { const r = seeded(`carimbo:${today.album.key}`); return (r() - 0.5) * 16; }, [today.album.key]);
  const ticker = leitura ? "do arquivo" : atualizando ? "atualizando…" : semSinal ? `sem sinal desde ${new Date(view.updatedAt).toTimeString().slice(0, 5)}` : vivo ? "ao vivo" : fechou ? "fechado" : `atualizado às ${new Date(view.updatedAt).toTimeString().slice(0, 5)}`;

  return (
    <MotionConfig reducedMotion="user">
    {/* a folha de cima: ao trocar de edição, sai da mesa por cima da de baixo */}
    <motion.div ref={wrapRef} className={styles.wrap} style={style} exit={{ zIndex: 3, transition: { duration: 0 } }}>
      <Filtros />
      {/* o resto da edição, embaixo da folha: só as bordas aparecem */}
      <motion.div className={styles.monte} aria-hidden="true" exit={{ opacity: 0, transition: { duration: 0 } }}><i /><i /></motion.div>
      <motion.article ref={folhaRef} animate={folhaCtl} initial={false} exit={papelFisico.sai}
        className={styles.folha} style={{ ...style, transformOrigin: `50% ${Math.round(papelFisico.dobra * 0.55)}px` }} data-noite={noite || undefined} aria-label={`O Clássico, edição de ${today.date}${leitura ? ", do arquivo" : ""}`}>
        <div className={styles.luz} aria-hidden="true"><motion.i style={{ x: papelFisico.luzX, y: papelFisico.luzY }} /></div>
        <div className={styles.dobra} aria-hidden="true" />
        <div className={styles.miolo}>
          <header className={styles.cabeca} data-prensa="fio">
            <div className={`${styles.orelha} ${styles.orelhaEsq}`}><span className={styles.caps}>Ano I</span><span className={styles.caps}>edição nº</span><span className={styles.nEd} role="img" aria-label={String(today.editionNo)}><Conta value={today.editionNo} de={parada ? today.editionNo : 0} /></span></div>
            <Masthead />
            <div className={`${styles.orelha} ${styles.orelhaDir}`}>
              <Ceu key={`c${tempo.i}`} tipo={tempo.frase.c} />
              <b key={`t${tempo.i}`} className={styles.previsao}>{tempo.frase.t}</b>
              <span key={`d${tempo.i}`} className={styles.previsao}>{tempo.frase.d}</span>
            </div>
          </header>
          <div className={`${styles.datas} ${styles.caps}`} data-prensa="fio">
            <span><span className={styles.soCel}>Edição nº {today.editionNo} · </span>{today.slot > 0 && "2ª edição · "}{today.date}</span><span>Preço: {Math.max(1, Math.round(total / 60))} minutos</span>{leitura && <button type="button" className={styles.edicao2} onClick={cal.onHoje}>voltar pra hoje</button>}{!leitura && !visita && today.podeTrocar && <button type="button" className={styles.edicao2} disabled={sorteando} onClick={onSortear} title="Uma troca por dia. O disco trocado descansa um mês antes de voltar pra fila">{sorteando ? "sorteando…" : "outro disco"}</button>}{!visita && today.podeSegunda && <button type="button" className={styles.edicao2} disabled={puxando} onClick={onSegunda} title="Puxa pra hoje o disco de amanhã">{puxando ? "rodando…" : "2ª edição"}</button>}<button type="button" className={styles.edicao2} aria-pressed={noite} onClick={onEdicao}>{noite ? "edição do dia" : "edição da noite"}</button>
          </div>
          <div className={styles.ticker} data-prensa="fio">
            {/* o último pedido falhou: a folha na tela é a da última vez que deu certo, e isso tem que estar escrito */}
            <button type="button" className={`${styles.vivo} ${styles.caps}`} data-ao={(vivo && !semSinal) || undefined} onClick={entrar} title="Entrar na Sala de Escuta">
              <i aria-hidden="true" />{ticker}<span className={styles.sala}>sala</span>
            </button>
            <div className={styles.corre} aria-hidden="true" onMouseEnter={() => { letreiroParado.current = true; }} onMouseLeave={() => { letreiroParado.current = false; }}><div ref={trilhoRef} className={styles.trilho}>{[0, 1].map((g) => <div key={g}>{linhasTicker.map((l, i) => <span key={i} ref={i === 0 && g === 0 ? vivoTxtRef : undefined}>{l}</span>)}</div>)}</div></div>
          </div>

          {view.outra && <Edicoes view={view} onVer={onVer} rotulo={leitura ? `Edições de ${today.date}` : "Edições de hoje"} />}

          <div className={styles.grade}>
            <article ref={leadRef} className={styles.lead}>
              <span className={styles.chapeu} data-prensa="tinta">{today.headline.chapeu}</span>
              <h2 ref={mancheteRef} className={`${styles.manchete} ${extra ? styles.grande : ""}`} data-grifado={[...pen.started].some((id) => id.startsWith("grifo")) || undefined} aria-live="polite">
                {partes.map((parte, j) => { const pal = parte.split(/(\s+)/).filter(Boolean).map((w, k) => (/^\s+$/.test(w) ? w : <span key={k} data-p data-prensa="palavra" className={styles.p}>{w}</span>)); return j % 2 ? <mark key={j}>{pal}</mark> : <span key={j}>{pal}</span>; })}
              </h2>
              <p className={styles.fina} data-prensa="tinta">{today.headline.fina}</p>
              <div className={styles.corpo}>
                <div>
                  <figure className={styles.foto}>
                    <div ref={capaRef} className={styles.capa} data-prensa="capa">
                      <CapaEstudio capa={capa} titulo={today.album.title} artista={today.album.artist} rotulo={rotulo} vivo={vivo} q={leitura ? today.progress.heardSec / Math.max(1, total) : ouvido}
                        virada={virada} verso={verso} selo={coverProxyUrl(seloDoLado(originais, Math.max(0, playingIndex >= 0 ? playingIndex : proxima), tracks.length))} festa={naOrdem} semente={today.album.key} recortada={recortada} />
                      <AnimatePresence initial={!parada}>{fechou && <Carimbo key={`${today.album.key}${naOrdem}${today.progress.tacada}`} texto={today.progress.tacada ? "de uma tacada" : naOrdem ? "na ordem" : "fechado"} sub={dataCurta} onBate={bate} gotas={!leitura} giro={giroCarimbo} tam={today.progress.tacada ? 0.62 : 0.86} noite={noite} cor={noite ? "#ff6b5f" : "#b3261e"} />}</AnimatePresence>
                    </div>
                    <figcaption data-prensa="corpo">{today.album.title}, {today.album.artist}, {today.album.year}.{originais && <> Na edição original: {originais.edicao}.</>} <span className={styles.dica}>Dá pra puxar o disco pela borda.</span>{today.edition?.sourceUrl && <> <a href={today.edition.sourceUrl} target="_blank" rel="noreferrer">Abrir no Apple Music</a></>}</figcaption>
                  </figure>
                  <div className={styles.botoesCapa} data-prensa="corpo">
                    <button type="button" className={styles.fio} aria-pressed={virada} onClick={() => setVirada((v) => !v)}>{virada ? "ver a capa" : "virar capa"}</button>
                    <button type="button" className={`${styles.fio} ${styles.forte}`} onClick={entrar}>entrar na sala</button>
                  </div>
                  {tracks.length > 0 && <Visor tracks={tracks} index={vivo ? playingIndex : proxima} tocando={vivo} pos={pos} disco={today.spotify} conta={view.spotify} slot={today.slot} leitura={leitura}
                    peloSpotify={Boolean(noAr)} busca={buscaNoSpotify(today.album.title, today.album.artist)} onCutuca={() => setCutucada((n) => n + 1)} />}
                  {today.story && today.story.tres.length > 0 && (
                    <aside className={styles.naoperde} data-prensa="corpo" aria-label={(today.progress.complete ? fizeram : naoPerde)(today.story.tres.length)}><h3>{(today.progress.complete ? fizeram : naoPerde)(today.story.tres.length)}</h3><ol>
                      {today.story.tres.map((t) => <li key={t.faixa}><span className={styles.nn}>{dois(t.faixa)}</span><p><button type="button" className={styles.cita} onClick={(e) => cita(t.faixa - 1, e.currentTarget)}>{tracks[t.faixa - 1]?.name}</button>, {t.por.replace(/\.$/, "")}.</p></li>)}
                    </ol></aside>
                  )}
                  {today.creditos && <FichaTecnica ficha={today.creditos} className={styles.fichaTecnica} />}
                </div>
                <div className={styles.materia} data-prensa="corpo">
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
              <Ganchos ganchos={today.ganchos ?? []} abrindo={cal.abrindo} onEdicao={cal.onAbrir} />
              {!visita && (today.podeDevolver || today.devolvido) && <Devolver key={`devolver-${today.album.key}`} devolvido={today.devolvido} onDevolver={(devolvido) => onDevolver(today.album.key, devolvido)} />}
              {(today.review || (!leitura && !visita && today.progress.heard.length > 0)) && <Critica key={today.album.key} albumKey={today.album.key} title={today.album.title} review={today.review}
                favoritas={today.favoritas.flatMap((f) => tracks[f.i]?.name ?? [])} onSalvar={onAvaliar} soLer={leitura || visita !== null} />}
            </article>

            <aside className={styles.lateral} data-prensa="corpo">
              {onOuvi && !leitura && tracks.length > 0 && <section><h2>O que tu ouviu</h2>
                <Ouvi tracks={tracks} ouvidas={heardSet} completo={today.progress.complete} onOuvi={onOuvi} />
              </section>}
              <section><h2>Boletim das faixas</h2>
                <Boletim titulo={today.album.title} tracks={tracks} notas={notas} tres={tres} ouvidas={heardSet} noAr={playingIndex} pos={pos} quebras={today.progress.breaks} intervalos={today.progress.intervalos ?? []} citada={citando?.i ?? null} />
              </section>
              <section><h2>Placar do dia</h2>
                <div className={styles.placar}>
                  <div className={styles.ancora} role="img" aria-label={`${today.progress.heard.length} de ${tracks.length} faixas`}><Roda semente={`placar:${today.dayKey}:${today.slot}`} ativo={fechou} folga={6} atraso={1.2} cor="var(--preto)" /><span className={styles.g}><Conta value={today.progress.heard.length} de={parada ? today.progress.heard.length : 0} /><span className={styles.de}>/{tracks.length}</span></span><small>faixas</small></div>
                  <div role="img" aria-label={`${minutos} minutos`}><span className={styles.g}><Conta value={minutos} de={parada ? minutos : 0} /><span className={styles.de}>′</span></span><small>minutos</small></div>
                  <div role="img" aria-label={`${quebras} ${quebras === 1 ? "quebra" : "quebras"}`}><span className={styles.g}><Conta value={quebras} de={parada ? quebras : 0} /></span><small>{quebras === 1 ? "quebra" : "quebras"}</small></div>
                </div>
                {!leitura && <div className={styles.temporada}>
                  <div><Risquinhos discos={semana.inteiros} hoje={fechou} /><b>{semana.inteiros}</b><span>{semana.inteiros >= semana.meta ? "na semana, semana boa" : `na semana; ${semana.meta} fazem uma boa`}</span></div>
                  <div><b>{view.season.complete}</b><span>discos inteiros</span></div>
                  <div><b>{view.season.naOrdem}</b><span>na ordem</span></div>
                </div>}
                {!leitura && semana.boas > 1 && <p className={styles.semanas}>{semana.boas} semanas boas seguidas.</p>}
                {!leitura && <button type="button" className={`${styles.edicao2} ${styles.manda}`} onClick={mandar}>mandar a primeira página</button>}
              </section>
              <section><CartaoMes month={view.month} papel={papel} aberto={today.dayKey} q={leitura ? 0 : today.slot > 0 ? 1 : ouvido} cal={cal} /></section>
              <section><Link className={styles.estanteLink} href="/classicos/estante" onPointerEnter={preparaEstante} onFocus={preparaEstante} onTouchStart={preparaEstante}>tua estante <span aria-hidden="true">→</span></Link></section>
            </aside>
          </div>

          {leitura ? <div className={styles.bancas}>
            <p>Edição de {today.date}, guardada como o dia terminou.{today.depois?.fechouEm ? ` O disco fechou depois, em ${dois(Number(today.depois.fechouEm.slice(8)))}/${today.depois.fechouEm.slice(5, 7)}.` : ""}</p>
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
      </motion.article>
      <dialog ref={dlgRef} className={styles.dlg} aria-labelledby="classicos-dlg">
        <canvas ref={cartaoRef} width={1080} height={1350} role="img" aria-label="A primeira página de hoje como cartão" />
        <div className={styles.pe}><span id="classicos-dlg">A primeira página de hoje</span><span style={{ display: "flex", gap: 8 }}><button type="button" onClick={() => void compartilhar()}>mandar</button><button type="button" onClick={() => dlgRef.current?.close()}>fechar</button></span></div>
      </dialog>
    </motion.div>
    </MotionConfig>
  );
}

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
      <p className={styles.ouviDica}>Sem histórico de escuta, quem conta é tu: marca cada faixa quando ouvir. Pode parar e voltar: inteiro e na ordem, a edição comemora.</p>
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
