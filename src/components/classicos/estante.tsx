"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, MotionConfig, motion, useAnimationControls, useMotionTemplate, useMotionValue, useSpring, useTransform } from "framer-motion";
import { coverProxyUrl } from "@/lib/cover";
import { inkOn, readTint, type Tint } from "@/lib/cover-tint";
import { albumFraction, discoFechado, type ClassicEstante } from "@/modules/classics/application/classics-view";
import { carrega } from "./foto";
import { useParteDeDentro } from "./parte-de-dentro";
import { leEstante } from "./previa-estante";
import { Capa, Filtros, MOLA, NOTAS, grao, madeira, molaPesada } from "./kit";
import styles from "./estante.module.css";

type Disco = ClassicEstante["discos"][number];
type Modo = "ano" | "cor" | "nota" | "colecao";
const MODOS: Array<[Modo, string]> = [["ano", "Por ano"], ["cor", "Por cor"], ["nota", "Por nota"], ["colecao", "Por coleção"]];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const CORES_KEY = "arcadium:estante-cores";

const hash = (k: string) => { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const alturaDe = (k: string) => 196 + (hash(k) % 40);
const largDe = (min: number) => Math.max(26, Math.min(64, Math.round(22 + min * 0.5)));
const curta = (dayKey: string) => `${Number(dayKey.slice(8))} · ${MESES[Number(dayKey.slice(5, 7)) - 1]} · ${dayKey.slice(0, 4)}`;
const rgb = (t: Tint) => t.split(" ").map(Number) as [number, number, number];

/** A cor da lombada: a da capa, quando já deu pra ler; antes, um papelão tingido pelo nome do disco. */
function corDe(d: Disco, tint: Tint | undefined) {
  if (tint) {
    const [r, g, b] = rgb(tint);
    return { fundo: `rgb(${r},${g},${b})`, tinta: inkOn(tint) === "dark" ? "#151412" : "#f1ece2", acento: inkOn(tint) === "dark" ? "rgba(21,20,18,.55)" : "rgba(241,236,226,.6)" };
  }
  const h = hash(d.key) % 360;
  return { fundo: `hsl(${h} 18% 26%)`, tinta: "#efe6d6", acento: `hsl(${(h + 40) % 360} 40% 60%)` };
}
function matiz(tint: Tint | undefined) {
  if (!tint) return 2000;
  const [r, g, b] = rgb(tint).map((v) => v / 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  if (s < 0.2) return 1000 + (1 - l) * 100;
  const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
}

/** Cada disco na ordem da estante; o primeiro de cada grupo leva a divisória junto, pra ela não ficar sozinha no fim da prateleira. */
type Item = { d: Disco; divisoria: string | null };
function ordena(lista: Disco[], modo: Modo, cores: Record<string, Tint>): Item[] {
  const l = [...lista];
  const fila = (d: Disco) => (d.lugar === "fila" ? 1 : 0);
  if (modo === "ano") l.sort((a, b) => a.year - b.year || a.title.localeCompare(b.title));
  if (modo === "cor") l.sort((a, b) => matiz(cores[a.key]) - matiz(cores[b.key]) || a.title.localeCompare(b.title));
  if (modo === "nota") l.sort((a, b) => fila(a) - fila(b) || (b.rating ?? 0) - (a.rating ?? 0) || albumFraction(b.state) - albumFraction(a.state) || a.title.localeCompare(b.title));
  if (modo === "colecao") l.sort((a, b) => Number(!a.collection) - Number(!b.collection) || (a.collection ?? "").localeCompare(b.collection ?? "") || a.year - b.year);
  const grupo = (d: Disco) => {
    if (modo === "ano") { const dec = Math.floor(d.year / 10) * 10; return dec < 2000 ? `anos ${String(dec).slice(2)}` : `anos ${dec}`; }
    if (modo === "nota") return d.lugar === "fila" ? "amanhã" : d.rating ? "★".repeat(d.rating) : "sem nota";
    if (modo === "colecao") return d.collection ?? "avulsos";
    return null;
  };
  const out: Item[] = [];
  let antes: string | null = null;
  for (const d of l) { const g = grupo(d); out.push({ d, divisoria: g && g !== antes ? g : null }); if (g) antes = g; }
  return out;
}

/** Em que pé o disco está: inteiro, pela metade, na banca (o dia passou e ninguém ouviu), o de hoje, que ainda corre, ou o de amanhã. */
type Estado = "" | "inteiro" | "metade" | "banca" | "hoje" | "amanha";
const ESTADOS: Array<[Estado, string]> = [["", "em qualquer estado"], ["inteiro", "ouvido inteiro"], ["metade", "pela metade"], ["banca", "na banca"], ["hoje", "o de hoje"], ["amanha", "o de amanhã"]];
const estadoDe = (d: Disco): Estado => (d.lugar === "fila" ? "amanha" : discoFechado(d.state) ? "inteiro" : d.state ? "metade" : d.lugar === "hoje" ? "hoje" : "banca");
const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const salaDe = (d: Disco) =>
  d.lugar === "hoje" ? `/classicos/sala${d.dia && d.dia.slot > 0 ? `?slot=${d.dia.slot}` : ""}` : d.dia ? `/classicos/sala?dia=${d.dia.dayKey}&slot=${d.dia.slot}` : null;
/** As voltas, numa frase: o disco que ficou, contado sem placar. */
function voltasTexto(d: Disco): string | null {
  const v = d.voltas;
  if (!v) return null;
  const dias = v.dias === 1 ? "um dia" : `${v.dias} dias`;
  return `voltou à vitrola em ${dias}${v.inteiras ? `, ${v.inteiras === 1 ? "uma vez" : `${v.inteiras} vezes`} inteiro` : ""}`;
}

function etiqueta(d: Disco) {
  if (d.lugar === "fila") return "lacrado, amanhã nas bancas";
  if (d.lugar === "hoje") return discoFechado(d.state) ? "fechado hoje" : "tocando hoje";
  const quando = d.dia ? curta(d.dia.dayKey) : "";
  if (d.state === "tacada") return `de uma tacada, ${quando}`;
  if (d.state === "ordem") return `inteiro e na ordem, ${quando}`;
  if (d.state === "inteiro") return d.fechouEm ? `inteiro, fechado em ${curta(d.fechouEm)}` : `fechado em ${quando}`;
  if (d.state) return `${d.state.heard} de ${d.state.total} faixas, ${quando}`;
  return `saiu em ${quando}, ainda lacrado`;
}

/** A estante: a sala escura, as lombadas na cor das capas e o fichário que reorganiza tudo. */
export function Estante() {
  const [discos, setDiscos] = useState<Disco[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const carregar = async () => {
    setErro(null);
    try {
      const { ok, payload } = await leEstante();
      if (!ok || !payload?.estante) throw new Error(payload?.error ?? "A estante não abriu agora.");
      setDiscos((payload.estante as ClassicEstante).discos);
    } catch (error) { setErro((error as Error).message); }
  };
  useEffect(() => { void carregar(); }, []);

  // as cores das capas: lidas uma vez, guardadas neste aparelho
  const [cores, setCores] = useState<Record<string, Tint>>({});
  useEffect(() => {
    try { setCores(JSON.parse(window.localStorage.getItem(CORES_KEY) ?? "{}") as Record<string, Tint>); } catch { /* sem cores guardadas */ }
  }, []);
  useEffect(() => {
    if (!discos) return;
    let vivo = true;
    const guardadas = (() => { try { return JSON.parse(window.localStorage.getItem(CORES_KEY) ?? "{}") as Record<string, Tint>; } catch { return {}; } })();
    const faltam = discos.filter((d) => d.artworkUrl && !guardadas[d.key]);
    let i = 0;
    const proxima = async (): Promise<void> => {
      const d = faltam[i++];
      if (!d || !vivo) return;
      const img = await carrega(coverProxyUrl(d.artworkUrl));
      const tint = img ? readTint(img) : null;
      if (tint && vivo) {
        guardadas[d.key] = tint;
        setCores((c) => ({ ...c, [d.key]: tint }));
        try { window.localStorage.setItem(CORES_KEY, JSON.stringify(guardadas)); } catch { /* aparelho sem espaço: lê de novo da próxima vez */ }
      }
      return proxima();
    };
    void Promise.all([proxima(), proxima(), proxima()]);
    return () => { vivo = false; };
  }, [discos]);

  const [modo, setModo] = useState<Modo>("ano");
  const [aberto, setAberto] = useState<{ d: Disco; rect: DOMRect } | null>(null);
  // a busca e os filtros: a estante cresce um disco por dia, e achar um não pode depender da prateleira
  const [busca, setBusca] = useState(""), [caderno, setCaderno] = useState(""), [estado, setEstado] = useState<Estado>("");
  const cadernos = useMemo(() => [...new Set((discos ?? []).map((d) => d.genre))].sort((a, b) => a.localeCompare(b)), [discos]);
  const achados = useMemo(() => {
    const termo = semAcento(busca.trim());
    return (discos ?? []).filter((d) => (!termo || semAcento(`${d.title} ${d.artist} ${d.year}`).includes(termo)) && (!caderno || d.genre === caderno) && (!estado || estadoDe(d) === estado));
  }, [discos, busca, caderno, estado]);
  const itens = useMemo(() => ordena(achados, modo, cores), [achados, modo, cores]);
  const filtrando = Boolean(busca.trim() || caderno || estado);
  const conta = useMemo(() => {
    const l = discos ?? [];
    const minutos = l.reduce((s, d) => s + d.minutes * albumFraction(d.state), 0);
    return { fechados: l.filter((d) => discoFechado(d.state)).length, banca: l.filter((d) => estadoDe(d) === "banca").length, amanha: l.some((d) => d.lugar === "fila"), horas: Math.round(minutos / 60) };
  }, [discos]);

  // a sala escura: um foco de luz que acompanha a mão pela parede, e a cor do disco que ela aponta
  const lx = useMotionValue(0.5), slx = useSpring(lx, { stiffness: 30, damping: 14 });
  const px = useTransform(slx, (v) => `${(v * 100).toFixed(1)}%`);
  const foco = useMotionTemplate`radial-gradient(34% 70% at ${px} -8%, rgba(255,214,160,.16), rgba(255,214,160,.05) 55%, transparent 80%)`;
  const [luz, setLuz] = useState<{ c: string; x: number; y: number } | null>(null);
  const salaRef = useRef<HTMLDivElement>(null);

  return (
    <MotionConfig reducedMotion="user">
      <Filtros />
      <div ref={salaRef} className={styles.sala} onPointerMove={(ev) => lx.set(ev.clientX / window.innerWidth)}>
        <div className={styles.parede} style={{ backgroundImage: grao(0.55, 0.3, 5) }} />
        <motion.div className={styles.foco} style={{ background: foco }} />
        <AnimatePresence>
          {luz && <motion.div key={`${luz.c}${luz.x}`} className={styles.paredeCor} style={{ background: `radial-gradient(26% 54% at ${luz.x}% ${luz.y}px, ${luz.c}, color-mix(in srgb, ${luz.c} 45%, transparent) 38%, color-mix(in srgb, ${luz.c} 12%, transparent) 62%, transparent 82%)` }}
            initial={{ opacity: 0 }} animate={{ opacity: 0.5 }} exit={{ opacity: 0, transition: { duration: 0.9 } }} transition={{ duration: 0.7 }} />}
        </AnimatePresence>
        <header className={styles.cab}>
          <div>
            <Link href="/classicos" className={styles.fio}>← o jornal</Link>
            <h1>Tua estante</h1>
            {discos && <p>{conta.fechados} {conta.fechados === 1 ? "disco fechado" : "discos fechados"} · {conta.banca} na banca · {conta.horas} {conta.horas === 1 ? "hora" : "horas"} de escuta{conta.amanha ? " · e o de amanhã, lacrado" : ""}</p>}
          </div>
          <div className={styles.fichario} role="tablist" aria-label="Organizar a estante">
            {MODOS.map(([k, r]) => (
              <button key={k} type="button" role="tab" aria-selected={modo === k} className={styles.ficha} onClick={() => setModo(k)}>
                {modo === k && <motion.span layoutId="ficha-ativa" className={styles.fichaFundo} transition={MOLA} />}
                <svg className={styles.fichaForma} viewBox="0 0 120 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 40 C 8 40, 9 6, 22 4 L 98 3 C 111 5, 112 40, 120 40 Z" /></svg>
                <span>{r}</span>
              </button>
            ))}
          </div>
        </header>
        {discos && discos.length > 1 && <search className={styles.filtros}>
          <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="disco, artista ou ano" aria-label="Procurar na estante" />
          <select value={caderno} onChange={(e) => setCaderno(e.target.value)} aria-label="Caderno"><option value="">todos os cadernos</option>{cadernos.map((c) => <option key={c} value={c}>{c}</option>)}</select>
          <select value={estado} onChange={(e) => setEstado(e.target.value as Estado)} aria-label="Estado">{ESTADOS.map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select>
          {filtrando && <><span role="status">{achados.length} de {discos.length}</span><button type="button" className={styles.fio} onClick={() => { setBusca(""); setCaderno(""); setEstado(""); }}>limpar</button></>}
        </search>}
        {!discos ? (
          <div className={styles.vazia}>{erro ? <><p>{erro}</p><button type="button" className={styles.fio} onClick={() => void carregar()}>tentar de novo</button></> : <p className={styles.acende}>acendendo a estante…</p>}</div>
        ) : !discos.length ? (
          <div className={styles.vazia}><p>A estante ainda está vazia. O primeiro disco chega com o jornal de hoje.</p><Link className={styles.fio} href="/classicos">abrir o jornal</Link></div>
        ) : !itens.length ? (
          <div className={styles.vazia}><p>Nenhum disco da tua estante bate com isso.</p></div>
        ) : (
          <LayoutGroup>
            <div className={styles.prateleiras}>
              <div className={styles.tabuas} style={{ backgroundImage: madeira(0.55) }} />
              <AnimatePresence mode="popLayout" initial={false}>
                {itens.map(({ d: e, divisoria }) => <Lombada key={e.key} d={e} divisoria={divisoria} cor={corDe(e, cores[e.key])} oculto={aberto?.d.key === e.key} salaRef={salaRef} onAbrir={(rect) => setAberto({ d: e, rect })} onLuz={setLuz} />)}
              </AnimatePresence>
            </div>
          </LayoutGroup>
        )}
        <AnimatePresence>{aberto && <DiscoNaMao key={aberto.d.key} d={aberto.d} cor={corDe(aberto.d, cores[aberto.d.key])} rect={aberto.rect} onFechar={() => setAberto(null)} />}</AnimatePresence>
      </div>
    </MotionConfig>
  );
}

function Lombada({ d, divisoria, cor, oculto, salaRef, onAbrir, onLuz }: {
  d: Disco; divisoria: string | null; cor: ReturnType<typeof corDe>; oculto: boolean; salaRef: React.RefObject<HTMLDivElement | null>;
  onAbrir: (rect: DOMRect) => void; onLuz: (luz: { c: string; x: number; y: number } | null) => void;
}) {
  const [sobre, setSobre] = useState(false);
  const ref = useRef<HTMLButtonElement>(null);
  const h = alturaDe(d.key), w = largDe(d.minutes), lacrado = !d.state;
  // a cor do disco acende a parede atrás dele
  const acende = () => {
    setSobre(true);
    const r = ref.current?.getBoundingClientRect(), o = salaRef.current?.getBoundingClientRect();
    if (r && o) onLuz({ c: cor.fundo, x: ((r.left + r.width / 2 - o.left) / o.width) * 100, y: r.top + r.height / 2 - o.top });
  };
  const apaga = () => { setSobre(false); onLuz(null); };
  return (
    <motion.div layout className={styles.slot} transition={MOLA} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }} style={{ zIndex: sobre ? 5 : 1, paddingLeft: divisoria ? 30 : 0 }}>
      <AnimatePresence initial={false}>
        {divisoria && (
          <motion.div key={divisoria} className={styles.divisoria} initial={{ opacity: 0, y: 40 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 40, transition: { duration: 0.15 } }} transition={MOLA}>
            <div className={styles.divCartao}><span>{divisoria}</span></div>
          </motion.div>
        )}
      </AnimatePresence>
      <motion.button ref={ref} type="button" className={styles.lombada} data-lacrado={lacrado || undefined} data-hoje={d.lugar === "hoje" || undefined}
        style={{ width: w, height: h, "--c": cor.fundo, "--t": cor.tinta, "--a": cor.acento, opacity: oculto ? 0 : 1 } as React.CSSProperties}
        onPointerEnter={acende} onPointerLeave={apaga} onFocus={acende} onBlur={apaga}
        animate={{ y: sobre ? -16 : 0, scale: sobre ? 1.05 : 1 }} transition={{ type: "spring", stiffness: MOLA.stiffness * 1.6, damping: MOLA.damping * 0.8 }}
        onClick={() => ref.current && onAbrir(ref.current.getBoundingClientRect())}
        aria-label={`${d.title}, ${d.artist}, ${d.year}. ${d.rating ? `${d.rating} ${d.rating === 1 ? "estrela" : "estrelas"}, ` : ""}${etiqueta(d)}${d.voltas ? `, ${voltasTexto(d)}` : ""}`}>
        <span className={styles.lombTit}>{d.title}</span>
        <span className={styles.lombArt}>{d.artist}</span>
        <span className={styles.lombAno}>{d.year}</span>
        {lacrado && <i className={styles.celofane} />}
        {/* o disco que volta pra vitrola gasta: as quinas clareiam um pouco a cada dia de volta */}
        {d.voltas && <i className={styles.gasto} data-n={Math.min(3, d.voltas.dias)} aria-hidden="true" />}
      </motion.button>
      <motion.i className={styles.lombSombra} data-solto={sobre || undefined} animate={{ opacity: sobre ? 0.55 : 0.85, scaleX: sobre ? 1.3 : 1 }} transition={MOLA} style={{ width: w }} />
      <AnimatePresence>
        {sobre && !oculto && (
          <motion.div className={styles.selo} initial={{ opacity: 0, y: 10, rotate: -6, scale: 0.9 }} animate={{ opacity: 1, y: 0, rotate: -2, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 420, damping: 24 }} style={{ backgroundImage: grao(0.9, 0.25), bottom: h + 34, x: "-50%" }} aria-hidden="true">
            <b>{d.title}</b>
            {d.rating ? <span className={styles.seloEst}>{"★".repeat(d.rating)}<i>{"★".repeat(5 - d.rating)}</i></span> : null}
            <span>{etiqueta(d)}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/** O disco sai da prateleira de lado, vem pro centro e gira de frente como caixa; virando, a crítica e o verso. */
function DiscoNaMao({ d, cor, rect, onFechar }: { d: Disco; cor: ReturnType<typeof corDe>; rect: DOMRect; onFechar: () => void }) {
  const router = useRouter();
  const [tela] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  const S = Math.min(tela.w * 0.72, tela.h * 0.62, 460);
  const T = Math.max(6, rect.width * (S / rect.height));
  // na prateleira a lombada é grossa pra caber o título; na mão, o disco afina até a grossura de um LP
  // (o duplo, um pouco mais), e engrossa de novo antes de voltar pro lugar
  const fino = Math.max(14, Math.min(T, S * 0.095 * (rect.width / 64)));
  const espessura = useSpring(T, molaPesada(0.5, 0.95));
  const varT = useTransform(espessura, (v) => `${v}px`);
  const de = { x: rect.left + rect.width / 2 - tela.w / 2, y: rect.top + rect.height / 2 - tela.h / 2, scale: rect.height / S, rotateY: 90, rotateX: 0 };
  const [verso, setVerso] = useState(false);
  const [saindo, setSaindo] = useState(false);
  const ctl = useAnimationControls();
  const mx = useMotionValue(0), my = useMotionValue(0);
  const tx = useSpring(useTransform(mx, (v) => v * 10), { stiffness: 80, damping: 14 }), ty = useSpring(useTransform(my, (v) => -v * 8), { stiffness: 80, damping: 14 });
  const deRef = useRef(de);

  // o encarte: a capa dupla de verdade, quando a imagem de dentro carrega; sem ela, o encarte do Arcadium sai da capa
  const { dupla, esq: dentroEsq, dir: dentroDir } = useParteDeDentro(d.dentro, d.dentroDir);
  const podeAbrir = d.lugar !== "fila";
  const [aberto, setAberto] = useState(false);
  // aberta, a capa ocupa duas: o disco anda meio passo pro lado e diminui pra caber na tela
  const cabe = Math.min(1, (tela.w * 0.94) / (2 * S), (tela.h * 0.8) / S);
  const giro = useSpring(0, molaPesada(0.3, 0.95));
  useEffect(() => { giro.set(aberto && dupla ? -180 : 0); }, [aberto, dupla, giro]);
  const sombraGiro = useTransform(giro, [0, -90, -180], [0, 0.55, 0]);
  const baseVis = useTransform(giro, [0, -4], [0, 1]);

  useEffect(() => {
    ctl.set(deRef.current);
    void ctl.start({ x: 0, y: -10, scale: 1, rotateY: 0, transition: molaPesada(0.55, 0.95) });
    espessura.set(fino);
  }, [ctl, espessura, fino]);
  useEffect(() => { if (!saindo) void ctl.start({ rotateY: verso ? 180 : 0, transition: MOLA }); }, [verso, saindo, ctl]);
  const primeiro = useRef(true);
  useEffect(() => {
    if (primeiro.current) { primeiro.current = false; return; }
    if (!saindo) void ctl.start({ x: aberto ? (dupla ? S / 2 : -S / 2) * cabe : 0, y: aberto ? 0 : -10, scale: aberto ? cabe : 1, transition: molaPesada(0.45, 0.95) });
  }, [aberto, dupla, saindo, S, cabe, ctl]);
  const abrir = () => { setVerso(false); setAberto(true); };
  const fechar = async () => {
    if (saindo) return;
    if (aberto) { setAberto(false); await new Promise((r) => setTimeout(r, 380)); }
    setSaindo(true);
    espessura.set(T);
    await ctl.start({ ...deRef.current, transition: molaPesada(0.7) });
    onFechar();
  };
  const fecharRef = useRef(fechar);
  fecharRef.current = fechar;
  const abertoRef = useRef(aberto);
  abertoRef.current = aberto;
  useEffect(() => {
    // o Esc fecha o encarte primeiro; com ele fechado, devolve o disco
    const k = (ev: KeyboardEvent) => { if (ev.key !== "Escape") return; if (abertoRef.current) setAberto(false); else void fecharRef.current(); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, []);
  const virarRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { virarRef.current?.focus({ preventScroll: true }); }, []);
  const sala = salaDe(d);
  const versoImg = coverProxyUrl(d.verso);
  // o verso vem do Cover Art Archive, que demora: pede assim que o disco sai da prateleira, não quando vira
  useEffect(() => { void carrega(versoImg); }, [versoImg]);
  return (
    <motion.div className={styles.mao} role="dialog" aria-modal="true" aria-label={`${d.title}, ${d.artist}`} initial={{ opacity: 0 }} animate={{ opacity: saindo ? 0 : 1 }} transition={{ duration: 0.5 }}
      onPointerMove={(ev) => { mx.set(ev.clientX / tela.w - 0.5); my.set(ev.clientY / tela.h - 0.5); }}>
      <button type="button" className={styles.maoFundo} onClick={() => void fechar()} aria-label="Devolver o disco pra estante" tabIndex={-1} />
      <motion.div className={styles.inclina} style={{ rotateY: tx, rotateX: ty }}>
        <motion.div className={styles.caixa} animate={ctl} style={{ width: S, height: S, marginLeft: -S / 2, marginTop: -S / 2, "--T": varT, "--S": `${S}px` } as unknown as React.CSSProperties}>
          <div className={`${styles.cx} ${styles.frente}`}>
            <Capa src={coverProxyUrl(d.artworkUrl)} titulo={d.title} artista={d.artist} />
            <div className={styles.brilho} />
            {!d.state && <i className={`${styles.celofane} ${styles.grande}`} />}
          </div>
          <div className={`${styles.cx} ${styles.tras}`} data-verso={versoImg ? true : undefined} style={versoImg ? { backgroundImage: `url(${versoImg})` } : { backgroundImage: grao(0.9, 0.25) }} inert={!verso}>
            <div className={styles.ficha2} style={versoImg ? { backgroundImage: grao(0.9, 0.25) } : undefined}>
              <div className={styles.trasCab}><span>{d.artist}</span><span>{d.year} · {d.genre}</span></div>
              <h2>{d.title}</h2>
              {d.rating ? <p className={styles.trasEst}>{"★".repeat(d.rating)}<i>{"★".repeat(5 - d.rating)}</i><span>{NOTAS[d.rating - 1]}</span></p> : null}
              {d.comment ? <blockquote>{d.comment}</blockquote> : d.state ? <p className={styles.semCritica}>Sem crítica ainda. Dá pra escrever no caderno da sala.</p> : null}
              <p className={styles.trasData}>{etiqueta(d)}{d.collection ? ` · ${d.collection}` : ""}{d.devolvido ? " · devolvido pra fila" : ""}</p>
              {d.voltas && <p className={styles.trasVoltas}>{voltasTexto(d)}</p>}
              {d.favoritas?.length ? <p className={styles.trasFavs}><span>★</span> {d.favoritas.map((f) => f.nome).join(" · ")}</p> : null}
              {sala
                ? <button type="button" className={styles.reouvir} onClick={() => router.push(sala)}>{discoFechado(d.state) ? "reouvir na sala" : "ouvir na sala"}</button>
                : <p className={styles.trasData}>Chega no jornal amanhã.</p>}
            </div>
          </div>
          {podeAbrir && (
            <div className={styles.folha} inert={verso} data-aberto={aberto || undefined} onClick={() => { if (!aberto && !verso) abrir(); }}>
              {dupla && (
                <motion.div className={styles.gfBase} style={{ ...dentroDir, opacity: baseVis }} aria-hidden="true">
                  <i className={styles.gfBaseLombada} />
                  <motion.i className={styles.gfBaseLuz} style={{ opacity: sombraGiro }} />
                </motion.div>
              )}
              {dupla && (
                <motion.div className={styles.gfCapa} style={{ rotateY: giro }} aria-hidden="true">
                  <div className={styles.gfFrente}><Capa src={coverProxyUrl(d.artworkUrl)} titulo={d.title} artista={d.artist} /><div className={styles.brilho} /></div>
                  <div className={styles.gfDentro} style={dentroEsq}><i /></div>
                </motion.div>
              )}
              {!dupla && (
                <motion.div className={styles.encarte} initial={false} animate={{ rotateY: aberto ? 0 : -179 }}
                  transition={aberto ? { ...molaPesada(0.35, 0.9), delay: 0.12 } : molaPesada(0.5)}
                  style={{ backgroundImage: grao(0.9, 0.28) }} aria-hidden={!aberto} inert={!aberto}>
                  <Encarte d={d} />
                </motion.div>
              )}
            </div>
          )}
          <div className={`${styles.cx} ${styles.lado} ${styles.esq}`} style={{ background: cor.fundo, color: cor.tinta }}><span>{d.title}</span></div>
          <div className={`${styles.cx} ${styles.lado} ${styles.dir}`} style={{ background: cor.fundo }} />
          <div className={`${styles.cx} ${styles.tampa} ${styles.cima}`} style={{ background: cor.fundo }} />
          <div className={`${styles.cx} ${styles.tampa} ${styles.baixo}`} style={{ background: cor.fundo }} />
        </motion.div>
      </motion.div>
      <motion.div className={styles.acoes} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: saindo ? 0 : 1 }} transition={{ ...MOLA, delay: saindo ? 0 : 0.5 }}>
        {podeAbrir && <button type="button" className={styles.fio} onClick={() => (aberto ? setAberto(false) : abrir())} aria-expanded={aberto}>{aberto ? "fechar o encarte" : dupla ? "abrir a capa" : "abrir o encarte"}</button>}
        {!aberto && <button ref={virarRef} type="button" className={styles.fio} onClick={() => setVerso((v) => !v)}>{verso ? "ver a capa" : d.state ? "virar: tua crítica" : "virar a caixa"}</button>}
        <button type="button" className={styles.fio} onClick={() => void fechar()}>devolver pra estante</button>
      </motion.div>
    </motion.div>
  );
}

const dois = (n: number) => String(n).padStart(2, "0");
const mmss = (s: number) => `${Math.floor(s / 60)}:${dois(Math.round(s % 60))}`;

/** O encarte do Arcadium, pro disco sem capa dupla: as faixas por lado, a linha do catálogo e a ficha. Só pra ler: tocar é na sala. */
function Encarte({ d }: { d: Disco }) {
  const faixas = d.faixas ?? [];
  const meio = Math.ceil(faixas.length / 2);
  const favs = new Set((d.favoritas ?? []).map((f) => f.i));
  const anotadas = (d.favoritas ?? []).filter((f) => f.nota);
  return (
    <div className={styles.papel}>
      <div className={styles.papelCab}><b>{d.title}</b><span>{d.artist} · {d.year}</span></div>
      {faixas.length ? (
        <div className={styles.papelCols}>
          {[faixas.slice(0, meio), faixas.slice(meio)].map((metade, l) => (
            <div key={l}>
              <h4>Lado {l ? "B" : "A"}</h4>
              <ol start={l ? meio + 1 : 1}>
                {metade.map((fx, k) => (
                  <li key={`${k}${fx.name}`} className={styles.papelFx}>
                    <span className={styles.papelN}>{dois((l ? meio : 0) + k + 1)}</span>
                    <span className={styles.papelNome}>{favs.has((l ? meio : 0) + k) && <i className={styles.papelFav} aria-label="favorita">★</i>}{fx.name}</span>
                    <span className={styles.papelD}>{mmss(fx.durationSec)}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      ) : <div />}
      {/* com anotação nas favoritas, o lápis do leitor toma o lugar da linha do catálogo */}
      {anotadas.length
        ? <ul className={styles.papelLapis}>{anotadas.map((f) => <li key={f.i}><b>★ {dois(f.i + 1)} {f.nome}</b> {f.nota}</li>)}</ul>
        : <p className={styles.papelWhy}>{d.why}</p>}
      <dl className={styles.papelFicha}>
        <div><dt>Gênero</dt><dd>{d.genre}</dd></div>
        {d.edicao && <div><dt>Edição</dt><dd>{d.edicao}</dd></div>}
        {d.dia && <div><dt>No jornal</dt><dd>{curta(d.dia.dayKey)}</dd></div>}
        {d.voltas && <div><dt>De volta</dt><dd>{d.voltas.dias === 1 ? "um dia" : `${d.voltas.dias} dias`}{d.voltas.inteiras ? `, ${d.voltas.inteiras}× inteiro` : ""}</dd></div>}
      </dl>
    </div>
  );
}
