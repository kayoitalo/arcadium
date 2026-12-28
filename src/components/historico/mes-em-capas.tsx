"use client";

import { motion } from "framer-motion";
import Link from "next/link";
import { useRef, useState } from "react";
import { Capa, PenLayer } from "@/components/amigo/fala";
import { circle } from "@/components/amigo/gestures";
import { boxOf } from "@/components/amigo/measure";
import { usePen } from "@/components/amigo/use-pen";
import { MOLA } from "@/components/classicos/kit";
import { cleanTitle } from "@/lib/music/track-title";
import { mancheteDoDia, type DiscoDoDia } from "@/modules/classics/domain/dia-de-escuta";
import { monthGrid, type MonthCovers, type MonthDay } from "@/modules/statistics/domain/month-calendar";
import styles from "./historico.module.css";

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const count = (value: number) => value.toLocaleString("pt-BR");
const plays = (value: number) => `${count(value)} ${value === 1 ? "audição" : "audições"}`;
const PARTES = ["dia", "volta", "livre"] as const;

/** "sábado, 7 de novembro", a partir do dia de calendário: sem fuso, o dia já é local. */
export function dayWords(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "long", day: "numeric", month: "long" })
    .format(new Date(Date.UTC(year, month - 1, date)));
}

const monthAway = (month: string, delta: number) => {
  const [year, index] = month.split("-").map(Number);
  return new Date(Date.UTC(year, index - 1 + delta, 1)).toISOString().slice(0, 7);
};

const estado = (disco: DiscoDoDia) => (disco.inteiro ? "inteiro" : disco.ouvidas ? `${disco.ouvidas} de ${disco.total} faixas` : disco.aberto ? "ainda não tocou" : "não tocou");
/** As audições do dia em três; sem Clássico, é tudo por conta de quem ouve. */
const partes = (entry: MonthDay) => ({ dia: entry.escuta?.doDia ?? 0, volta: entry.escuta?.volta ?? 0, livre: entry.escuta ? entry.escuta.livre : entry.plays });

/**
 * O mês em capas: em cada dia, o disco que o Clássico pôs na banca (sem
 * edição, o que mais tocou), e embaixo a escuta em três: do disco do dia, de
 * disco que voltou e por conta própria. A caneta circula o dia olhado e a
 * manchete fala dele; tocar num dia recorta o registro.
 */
export function MesEmCapas({ data, selected, onSelect, onMonth, busy, reduced }: {
  data: MonthCovers;
  /** O dia que recorta o registro agora, se houver. */
  selected: string | null;
  onSelect: (day: string | null) => void;
  onMonth: (month: string) => void;
  /** Outro mês está vindo. */
  busy: boolean;
  reduced: boolean;
}) {
  const [aimed, setAimed] = useState<string | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const cellRefs = useRef(new Map<string, HTMLElement>());
  const silence = useRef<ArrayLike<number> | null>(null);

  const all = monthGrid(data.month, data.today, data.days);
  // o calendário vai até a semana de hoje: o resto do mês ainda não aconteceu e só ocuparia tela
  const todayAt = all.findIndex((cell) => cell.day === data.today);
  const cells = todayAt < 0 ? all : all.slice(0, Math.ceil((todayAt + 1) / 7) * 7);
  const find = (day: string | null) => data.days.find((entry) => entry.day === day);
  const now = find(aimed) ?? find(selected) ?? data.days.at(-1) ?? null;
  const max = Math.max(1, ...data.days.map((entry) => entry.plays));
  const [year, month] = data.month.split("-").map(Number);
  const monthName = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "long" }).format(new Date(Date.UTC(year, month - 1, 1)));
  const named = `${monthName}${year !== Number(data.today.slice(0, 4)) ? ` de ${year}` : ""}`;

  const pen = usePen(stage, (origin) => {
    const node = now && cellRefs.current.get(now.day);
    if (!now || !node) return null;
    const id = `dia:${now.day}`;
    return { gestures: [{ id, layer: "over", strokes: [circle(boxOf(node, origin), id, 6, { exponent: 4 })], width: 2, cap: "round" }], wave: null, notes: [] };
  }, `${data.month}|${now?.day ?? ""}|${data.days.length}`, { settle: 30 });

  return (
    <section className={styles.month} aria-label={`${named}, dia a dia`} aria-busy={busy}>
      <header className={styles.monthHead}>
        <p className={styles.monthNav}>
          <button type="button" disabled={busy || data.month <= data.first} onClick={() => onMonth(monthAway(data.month, -1))} aria-label="Mês anterior">‹</button>
          <span aria-live="polite">{named}</span>
          <button type="button" disabled={busy || data.month >= data.today.slice(0, 7)} onClick={() => onMonth(monthAway(data.month, 1))} aria-label="Próximo mês">›</button>
        </p>
        <h2>{now ? mancheteDoDia(Number(now.day.slice(8)), now.escuta, now.classicos[0] ?? null, now.album && cleanTitle(now.album), now.plays) : `${named.charAt(0).toUpperCase()}${named.slice(1)} ficou em silêncio.`}</h2>
      </header>
      <div className={styles.calendar}>
        <div className={styles.weekdays} aria-hidden="true">
          {WEEKDAYS.map((name) => <span key={name}>{name}</span>)}
        </div>
        <div ref={stage} className={styles.monthStage}>
          <ol className={styles.days}>
            {cells.map((cell, index) => {
              if (!cell.day) return <li key={`vão-${index}`} aria-hidden="true" />;
              const { entry } = cell;
              if (!entry) {
                return <li key={cell.day} className={styles.day} data-empty="true" data-future={cell.future || undefined}>
                  <span className={styles.dayNumber}>{cell.number}</span>
                </li>;
              }
              const [disco] = entry.classicos, on = selected === entry.day, soma = partes(entry);
              const title = disco?.title ?? entry.album ?? "·", aim = () => setAimed(entry.day);
              return (
                <li key={cell.day} className={styles.day} data-on={on || undefined}
                  data-estado={disco && !disco.inteiro ? (disco.ouvidas || disco.aberto ? "meio" : "banca") : undefined}>
                  <button type="button" aria-pressed={on} onMouseEnter={aim} onFocus={aim}
                    ref={(node) => { if (node) cellRefs.current.set(entry.day, node); else cellRefs.current.delete(entry.day); }}
                    aria-label={`${dayWords(entry.day)}: ${plays(entry.plays)}, ${disco ? `${disco.title}, ${estado(disco)}` : `mais ${title}`}`}
                    onClick={() => { aim(); onSelect(on ? null : entry.day); }}>
                    <Capa cover={{ url: disco ? disco.coverUrl : entry.coverUrl, title, artist: (disco ? disco.artist : entry.artist) ?? undefined }} label={false} />
                    <span className={styles.dayNumber}>{cell.number}</span>
                    <span className={styles.dayBar} aria-hidden="true">
                      {PARTES.map((parte) => soma[parte] > 0 && <i key={parte} data-parte={parte} style={{ width: `${(soma[parte] / max) * 100}%` }} />)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <PenLayer pen={pen} signal={silence} reduced={reduced} />
        </div>
      </div>
      {now && <Dia entry={now} max={max} reduced={reduced} />}
    </section>
  );
}

/** O dia olhado: o disco, até onde ele foi, e a escuta em três barras que andam de um dia pro outro. */
function Dia({ entry, max, reduced }: { entry: MonthDay; max: number; reduced: boolean }) {
  const soma = partes(entry), { solto } = entry.escuta ?? {};
  const linhas = {
    dia: `${count(soma.dia)} do disco do dia`,
    volta: `${count(soma.volta)} de discos que voltaram`,
    livre: entry.escuta ? `${count(soma.livre)} por tua conta${solto ? `, ${solto.plays >= soma.livre * 0.7 ? "quase tudo" : "mais"} ${solto.nome}` : ""}` : plays(entry.plays),
  };
  return (
    <div className={styles.dayPanel}>
      <p className={styles.dayDate}>{dayWords(entry.day)}</p>
      {entry.classicos.map((disco) => (
        <p key={disco.slot} className={styles.dayDisc}>
          <b>{disco.title}</b>
          <span>{disco.artist}</span>
          <span>{estado(disco)}{disco.nota ? <em aria-label={`, nota ${disco.nota} de 5`}>{"★".repeat(disco.nota)}</em> : null}</span>
          <Link href={disco.aberto ? "/classicos" : `/classicos?dia=${disco.dayKey}${disco.slot ? `&slot=${disco.slot}` : ""}`}>abrir a edição →</Link>
        </p>
      ))}
      {!entry.classicos.length && entry.album && <p className={styles.dayDisc}><b>{cleanTitle(entry.album)}</b><span>{entry.artist}</span></p>}
      <ul className={styles.dayParts}>
        {PARTES.filter((parte) => soma[parte] > 0).map((parte) => (
          <li key={parte} data-parte={parte}>
            <motion.i aria-hidden="true" initial={false} animate={{ scaleX: soma[parte] / max }} transition={reduced ? { duration: 0 } : MOLA} />
            <span>{linhas[parte]}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
