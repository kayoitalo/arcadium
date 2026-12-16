"use client";

import { useRef, useState, type CSSProperties } from "react";
import { motion } from "framer-motion";
import { coverProxyUrl } from "@/lib/cover";
import type { AlbumState, ClassicMonth } from "@/modules/classics/application/classics-service";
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
  const chave = chaveDoMes(month), deHoje = month.hoje.slice(0, 7);
  const nome = `${MESES[month.month - 1]}${month.year !== Number(month.hoje.slice(0, 4)) ? ` de ${month.year}` : ""}`;
  return (
    <div className={styles.palco}>
      <h2 className={styles.topo}>
        <button type="button" className={styles.seta} disabled={chave <= month.primeiro || cal.virando} onClick={() => cal.onMes(outroMes(chave, -1))} aria-label="Mês anterior">‹</button>
        <span aria-live="polite">{virado ? `A tabela de ${nome.toLowerCase()}` : `${nome} em capas`}</span>
        <button type="button" className={styles.seta} disabled={chave >= deHoje || cal.virando} onClick={() => cal.onMes(outroMes(chave, 1))} aria-label="Próximo mês">›</button>
      </h2>
      <motion.div className={styles.cartao} initial={false} animate={{ rotateY: virado ? 180 : 0 }} transition={{ ...MOLA, stiffness: MOLA.stiffness * 0.7 }}>
        <div className={styles.face} inert={virado}>
          <Calendario month={month} papel={papel} aberto={aberto} q={q} cal={cal} />
        </div>
        <div className={`${styles.face} ${styles.tras}`} inert={!virado} style={{ backgroundImage: grao(0.9, 0.2) }}>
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
        const titulo = `${d}: ${item.title}${item.state ? ` (${estadoTexto(item.state)})` : ""}${item.segunda ? ", e a 2ª edição" : ""}`;
        return (
          <motion.button key={d} type="button" className={styles.dia} data-c data-meio={!cheio && !ehHoje && !ehAberto ? true : undefined} data-hoje={ehHoje || undefined} data-aberto={(ehAberto && !ehHoje) || undefined}
            data-abrindo={cal.abrindo === dayKey || undefined} aria-current={ehAberto ? "date" : undefined} aria-label={ehHoje ? `${titulo}, hoje` : `Abrir a edição de ${titulo}`}
            style={{ backgroundImage: capa ? `url("${capa}")` : undefined, "--q": `${Math.round(q * 100)}%`, "--folha": papel } as CSSProperties}
            whileHover={{ y: -3, scale: 1.06, zIndex: 3 }} transition={MOLA}
            title={titulo} onClick={() => (ehHoje ? cal.onHoje() : cal.onAbrir(dayKey))}>
            <span className={styles.dn}>{d}</span><b>{item.title}</b>
            {item.state && typeof item.state === "object" ? <i className={styles.q}>{item.state.heard}/{item.state.total}</i> : item.segunda && <i className={styles.q}>+1</i>}
            {item.state === "tacada" && !ehAberto && !ehHoje && <svg className={styles.tacada} viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true"><path d={roda(20, 20, 18.5, 18.5, d)} fill="none" stroke="#f3d31b" strokeWidth="3.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>}
            <Roda semente={`cal:${dayKey}`} ativo={ehAberto} folga={5} espessura={2.4} atraso={0.9} cor={ehHoje ? "var(--preto)" : "#f3d31b"} />
          </motion.button>
        );
      })}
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
