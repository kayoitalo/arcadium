"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { coverProxyUrl } from "@/lib/cover";
import type { AlbumState, ClassicMonth } from "@/modules/classics/application/classics-view";
import { MOLA, Roda, dois, grao } from "./kit";
import { roda } from "./tracos";
import styles from "./cartao-mes.module.css";

/** O que o calendário faz: abrir uma edição que passou, virar o mês e voltar pra hoje. */
export interface Navega { onAbrir: (dayKey: string, slot?: number) => void; onMes: (chave: string) => void; onHoje: () => void; abrindo: string | null; virando: boolean; naoAbriu: string | null; naoVirou: string | null }

export const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
/** A chave AAAA-MM de um mês do calendário. */
export const chaveDoMes = (m: { year: number; month: number }) => `${m.year}-${dois(m.month)}`;
const outroMes = (chave: string, delta: number) => { const [y, m] = chave.split("-").map(Number), t = y * 12 + (m - 1) + delta; return `${Math.floor(t / 12)}-${dois((t % 12) + 1)}`; };
export const estadoTexto = (s: AlbumState, total?: number) => (s === "tacada" ? "de uma tacada" : s === "inteiro" ? "inteiro" : s ? `${s.heard} de ${s.total}` : total ? "ainda não" : "");

/**
 * O cartão do mês: na frente, o mês em capas, onde cada dia com edição abre
 * aquela folha, só pra ler; virando, a tabela do mês, os discos em ordem
 * pela nota que o leitor deu, com a tacada marcada e os minutos.
 */
export function CartaoMes({ month, papel, aberto, q, cal }: { month: ClassicMonth; papel: string; aberto: string; q: number; cal: Navega }) {
  const [virado, setVirado] = useState(false);
  // o cartão tem a altura da face que está pra cima: o verso (a tabela) é mais alto que o mês em capas, e a frente não pode herdar o vão dele
  const frenteRef = useRef<HTMLDivElement>(null), versoRef = useRef<HTMLDivElement>(null);
  const [alturas, setAlturas] = useState<[number, number] | null>(null);
  useEffect(() => {
    const frente = frenteRef.current, verso = versoRef.current; if (!frente || !verso) return;
    const ro = new ResizeObserver(() => setAlturas([frente.offsetHeight, verso.offsetHeight]));
    ro.observe(frente); ro.observe(verso);
    return () => ro.disconnect();
  }, []);
  const chave = chaveDoMes(month), deHoje = month.hoje.slice(0, 7);
  const nome = `${MESES[month.month - 1]}${month.year !== Number(month.hoje.slice(0, 4)) ? ` de ${month.year}` : ""}`;
  return (
    <div className={styles.palco}>
      <h2 className={styles.topo}>
        <button type="button" className={styles.seta} disabled={chave <= month.primeiro || cal.virando} onClick={() => cal.onMes(outroMes(chave, -1))} aria-label="Mês anterior">‹</button>
        <span aria-live="polite">{virado ? `A tabela de ${nome.toLowerCase()}` : `${nome} em capas`}</span>
        <button type="button" className={styles.seta} disabled={chave >= deHoje || cal.virando} onClick={() => cal.onMes(outroMes(chave, 1))} aria-label="Próximo mês">›</button>
      </h2>
      <motion.div className={styles.cartao} initial={false} animate={{ rotateY: virado ? 180 : 0, height: alturas ? alturas[virado ? 1 : 0] : "auto" }} transition={{ ...MOLA, stiffness: MOLA.stiffness * 0.7 }}>
        <div ref={frenteRef} className={styles.face} inert={virado}>
          <Calendario month={month} papel={papel} aberto={aberto} q={q} cal={cal} />
        </div>
        <div ref={versoRef} className={`${styles.face} ${styles.tras}`} inert={!virado} style={{ backgroundImage: grao(0.9, 0.2) }}>
          <TabelaDoMes month={month} nome={nome} />
        </div>
      </motion.div>
      {cal.naoVirou && <p className={styles.aviso} role="status">{MESES[Number(cal.naoVirou.slice(5, 7)) - 1]} de {cal.naoVirou.slice(0, 4)} não abriu agora. Tenta de novo em instantes.</p>}
      {cal.naoAbriu && <p className={styles.aviso} role="status">A edição de {dois(Number(cal.naoAbriu.slice(8)))}/{cal.naoAbriu.slice(5, 7)} não abriu agora. Tenta de novo em instantes.</p>}
      <button type="button" className={styles.vira} aria-pressed={virado} onClick={() => setVirado((v) => !v)}>{virado ? "ver as capas" : "virar cartão"}</button>
    </div>
  );
}

/** O mês em capas: os dias com edição abrem a folha daquele dia; o de hoje e o aberto ganham a roda da caneta, que mora no próprio dia. */
function Calendario({ month, papel, aberto, q, cal }: { month: ClassicMonth; papel: string; aberto: string; q: number; cal: Navega }) {
  const { year, days, hoje } = month;
  const chave = chaveDoMes(month);
  const primeiroDia = new Date(Date.UTC(year, month.month - 1, 1)).getUTCDay(), total = new Date(Date.UTC(year, month.month, 0)).getUTCDate();
  const porDia = new Map(days.map((d) => [d.day, d]));
  // de que lado o mês novo entra: o da seta apertada
  const antes = useRef(chave), dir = useRef(0);
  if (antes.current !== chave) { dir.current = chave > antes.current ? 1 : -1; antes.current = chave; }
  return (
    <div key={chave} className={styles.cal} data-virando={cal.virando || undefined} data-dir={dir.current || undefined}>
      {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i} className={styles.sem}>{d}</span>)}
      {Array.from({ length: primeiroDia }, (_, i) => <span key={`b${i}`} />)}
      {Array.from({ length: total }, (_, i) => {
        const d = i + 1, dayKey = `${chave}-${dois(d)}`, item = porDia.get(d), ehHoje = dayKey === hoje, ehAberto = dayKey === aberto;
        if (!item) return <div key={d} className={styles.dia} data-futuro={dayKey > hoje || undefined}><span className={styles.dn}>{d}</span></div>;
        const capa = coverProxyUrl(item.artworkUrl), cheio = item.state === "tacada" || item.state === "inteiro";
        if (item.outra) return <DiaLeque key={d} d={d} dayKey={dayKey} coluna={(primeiroDia + i) % 7} item={item} outra={item.outra} ehHoje={ehHoje} ehAberto={ehAberto} papel={papel} cal={cal} />;
        const titulo = `${d}: ${item.title}${item.state ? ` (${estadoTexto(item.state)})` : ""}`;
        return (
          <motion.button key={d} type="button" className={styles.dia} data-c data-meio={!cheio && !ehHoje && !ehAberto ? true : undefined} data-hoje={ehHoje || undefined} data-aberto={(ehAberto && !ehHoje) || undefined}
            data-abrindo={cal.abrindo === dayKey || undefined} aria-current={ehAberto ? "date" : undefined} aria-label={ehHoje ? `${titulo}, hoje` : `Abrir a edição de ${titulo}`}
            style={{ backgroundImage: capa ? `url("${capa}")` : undefined, "--q": `${Math.round(q * 100)}%`, "--folha": papel } as CSSProperties}
            whileHover={{ y: -3, scale: 1.06, zIndex: 3 }} transition={MOLA}
            title={titulo} onClick={() => (ehHoje ? cal.onHoje() : cal.onAbrir(dayKey))}>
            <span className={styles.dn}>{d}</span><b>{item.title}</b>
            {item.state && typeof item.state === "object" && <i className={styles.q}>{item.state.heard}/{item.state.total}</i>}
            {item.state === "tacada" && !ehAberto && !ehHoje && <svg className={styles.tacada} viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true"><path d={roda(20, 20, 18.5, 18.5, d)} fill="none" stroke="#f3d31b" strokeWidth="3.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>}
            {/* a caneta preta marca o dia que está na folha; o amarelo é só da tacada */}
            <Roda semente={`cal:${dayKey}`} ativo={ehAberto} folga={5} espessura={2.4} atraso={0.9} cor="var(--preto)" />
          </motion.button>
        );
      })}
    </div>
  );
}

type DiaDoMes = ClassicMonth["days"][number];
const fracao = (s: AlbumState) => (s === "tacada" || s === "inteiro" ? 1 : s ? s.heard / Math.max(1, s.total) : 0);
const semHover = () => typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;

/**
 * O dia de duas edições: dois discos encostados, a mais nova na frente e a outra
 * espiando por trás. A mão chega (ou o foco, ou o primeiro toque, sem mouse) e
 * os dois abrem em leque por cima dos vizinhos; cada um abre a própria edição.
 */
function DiaLeque({ d, dayKey, coluna, item, outra, ehHoje, ehAberto, papel, cal }: {
  d: number; dayKey: string; coluna: number; item: DiaDoMes; outra: NonNullable<DiaDoMes["outra"]>; ehHoje: boolean; ehAberto: boolean; papel: string; cal: Navega;
}) {
  const [aberto, setAberto] = useState(false);
  const [toque] = useState(semHover);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!aberto || !toque) return;
    const fora = (ev: PointerEvent) => { if (!ref.current?.contains(ev.target as Node)) setAberto(false); };
    window.addEventListener("pointerdown", fora); return () => window.removeEventListener("pointerdown", fora);
  }, [aberto, toque]);
  // nas pontas da semana, o leque abre pra dentro do cartão
  const desvio = coluna === 0 ? 34 : coluna === 6 ? -34 : 0;
  const discos = [
    { slot: 0, title: item.title, artworkUrl: item.artworkUrl, state: item.state, tras: true },
    { slot: outra.slot, title: outra.title, artworkUrl: outra.artworkUrl, state: outra.state, tras: false },
  ];
  const abrir = (slot: number) => cal.onAbrir(dayKey, slot);
  return (
    <div ref={ref} className={styles.casa} data-aberto={aberto || undefined} data-abrindo={cal.abrindo === dayKey || undefined}
      onPointerEnter={toque ? undefined : () => setAberto(true)} onPointerLeave={toque ? undefined : () => setAberto(false)}
      onFocus={() => setAberto(true)} onBlur={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget as Node | null)) setAberto(false); }}>
      {discos.map((e) => {
        const capa = coverProxyUrl(e.artworkUrl), cheio = e.state === "tacada" || e.state === "inteiro", rotulo = e.slot ? "2ª" : "1ª";
        const titulo = `${d}: ${rotulo} edição, ${e.title}${e.state ? ` (${estadoTexto(e.state)})` : ""}`;
        // a régua de hoje vai no disco que está tocando hoje, o da frente
        const deHoje = ehHoje && !e.tras;
        return (
          <motion.button key={e.slot} type="button" className={`${styles.dia} ${styles.capaLeque}`} data-c data-meio={!cheio && !deHoje && !ehAberto ? true : undefined} data-hoje={deHoje || undefined}
            aria-label={ehHoje ? `${titulo}, hoje` : `Abrir a edição de ${titulo}`} title={titulo}
            style={{ backgroundImage: capa ? `url("${capa}")` : undefined, zIndex: e.tras ? 1 : 2, "--q": `${Math.round((deHoje ? fracao(e.state) : 0) * 100)}%`, "--folha": papel } as CSSProperties}
            initial={false}
            animate={aberto
              ? { x: `${(e.tras ? -58 : 58) + desvio}%`, y: "-14%", rotate: e.tras ? -7 : 6, scale: 1.45 }
              : { x: e.tras ? "-10%" : "4%", y: e.tras ? "-10%" : "4%", rotate: e.tras ? -7 : 0, scale: e.tras ? 0.94 : 1 }}
            whileHover={aberto ? { scale: 1.6, y: "-22%" } : undefined}
            transition={MOLA}
            onClick={() => (toque && !aberto ? setAberto(true) : abrir(e.slot))}>
            {!e.tras && <><span className={styles.dn}>{d}</span><b>{e.title}</b></>}
            {e.state && typeof e.state === "object" && <i className={styles.q}>{e.state.heard}/{e.state.total}</i>}
            {e.state === "tacada" && <svg className={styles.tacada} viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true"><path d={roda(20, 20, 18.5, 18.5, d + e.slot)} fill="none" stroke="#f3d31b" strokeWidth="3.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>}
            <AnimatePresence>{aberto && <motion.span key="et" className={styles.etiqueta} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ ...MOLA, delay: 0.06 }}>{rotulo}</motion.span>}</AnimatePresence>
          </motion.button>
        );
      })}
      <Roda semente={`cal:${dayKey}`} ativo={ehAberto} folga={5} espessura={2.4} atraso={0.9} cor="var(--preto)" />
    </div>
  );
}

const MOSTRA = 7;
const ehTacada = (s: AlbumState) => s === "tacada";
const fechado = (s: AlbumState) => s === "tacada" || s === "inteiro";

/** O verso do cartão: a tabela do mês, pela nota que o leitor deu. Com um disco por dia, gênero vira uma linha só. */
function TabelaDoMes({ month, nome }: { month: ClassicMonth; nome: string }) {
  const ouvidos = month.days.filter((d) => d.state);
  const fechados = ouvidos.filter((d) => fechado(d.state));
  const notas = ouvidos.filter((d) => d.rating).map((d) => d.rating as number);
  const media = notas.length ? notas.reduce((s, n) => s + n, 0) / notas.length : null;
  const tabela = [...ouvidos].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || Number(ehTacada(b.state)) - Number(ehTacada(a.state)) || Number(fechado(b.state)) - Number(fechado(a.state)) || a.day - b.day);
  const generos = new Map<string, number>();
  for (const d of month.days) if (d.genre) generos.set(d.genre, (generos.get(d.genre) ?? 0) + 1);
  const [gTop, gN] = [...generos].sort((a, b) => b[1] - a[1])[0] ?? ["", 0];
  const ate = month.today > 0 && month.today <= 31 ? `até o dia ${month.today}` : nome.toLowerCase();
  return (
    <div className={styles.tabela}>
      <div className={styles.tTopo}><b>A tabela do mês</b><span>{ate}</span></div>
      <div className={styles.nums}>
        <div><b>{fechados.length}</b><span>{fechados.length === 1 ? "disco fechado" : "discos fechados"}</span></div>
        <div><b>{media === null ? "—" : media.toFixed(1).replace(".", ",")}</b><span>tua nota média</span></div>
        <div><b>{ouvidos.filter((d) => ehTacada(d.state)).length}</b><span>de uma tacada</span></div>
      </div>
      {tabela.length ? (
        <table className={styles.classif}>
          <thead><tr><th>#</th><th>disco</th><th>nota</th><th>min</th></tr></thead>
          <tbody>{tabela.slice(0, MOSTRA).map((d, i) => (
            <tr key={d.dayKey}>
              <td>{i + 1}º</td>
              <td><span className={styles.titulo}>{d.title}</span>{ehTacada(d.state) && <i className={styles.tac}>tacada</i>}{!fechado(d.state) && d.state && typeof d.state === "object" && <i className={styles.meio}>{d.state.heard}/{d.state.total}</i>}</td>
              <td className={styles.est} aria-label={d.rating ? `${d.rating} de 5 estrelas` : "sem nota"}>{d.rating ? <>{"★".repeat(d.rating)}<i>{"★".repeat(5 - d.rating)}</i></> : <span className={styles.semNota}>sem nota</span>}</td>
              <td>{d.minutes || "—"}</td>
            </tr>
          ))}</tbody>
        </table>
      ) : <p className={styles.vazio}>Nenhum disco ouvido em {nome.toLowerCase()} ainda.</p>}
      {gTop && <p className={styles.pe}>{tabela.length > MOSTRA ? `e mais ${tabela.length - MOSTRA} · ` : ""}gênero do mês: <b>{gTop}</b>, {gN} {gN === 1 ? "disco" : "discos"}</p>}
    </div>
  );
}
