"use client";

import { Capa } from "@/components/amigo/fala";
import type { Evidence } from "@/modules/conversation/domain/conversation.types";
import { splitTrackTitle } from "@/lib/music/track-title";
import styles from "./conversa.module.css";
import own from "./provas-raras.module.css";

/*
 * As provas do que só acontece de vez em quando: a faixa em loop, quem
 * voltou depois de um sumiço e o ponto fora da curva. O fato vem em
 * destaque ao lado da capa; embaixo, as audições ou a lista que o sustentam.
 */

const decimal = (value: number) => value.toString().replace(".", ",");

type Register = (part: string) => (node: HTMLElement | null) => void;
/** O assunto da vez acende a capa; `register` dá à caneta as peças que a frase cita. */
interface Lit { playing: boolean; glow?: boolean; register?: Register }

/** O loop: quantas vezes seguidas, e a hora de cada uma — é a sequência de verdade. */
export function ProvaLoop({ evidence, playing, glow = false, register }: Lit & { evidence: Extract<Evidence, { kind: "loop" }> }) {
  const [day] = evidence.plays[0]?.split(" · ") ?? [""];
  const sameDay = evidence.plays.every((when) => when.startsWith(`${day} · `));
  return (
    <div className={styles.proof}>
      <div className={styles.solo}>
        <Capa cover={evidence.cover} playing={playing} className={styles.soloCover} innerRef={register?.("cover")} glow={glow} />
        <div className={own.fact}>
          <p className={own.value}>
            {evidence.times}× <span>seguidas</span>
          </p>
          <i ref={register?.("conta")} className={own.conta} aria-hidden="true" />
          <p ref={register?.("nome")} className={own.name}>{splitTrackTitle(evidence.track).title}</p>
          <p className={styles.who}>{evidence.artist}</p>
          <ol className={own.plays} aria-label="A hora de cada vez que tocou">
            {sameDay && <li className={own.playsDay}>{day}</li>}
            {evidence.plays.map((when, order) => (
              <li key={`${when}-${order}`} className={styles.when}>
                {sameDay ? when.split(" · ")[1] : when}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

/** A volta: a última vez antes do sumiço, a primeira depois, e o tempo entre as duas. */
export function ProvaVolta({ evidence, playing, glow = false, register }: Lit & { evidence: Extract<Evidence, { kind: "comeback" }> }) {
  return (
    <div className={styles.proof}>
      <div className={styles.solo}>
        <Capa cover={evidence.cover} playing={playing} className={styles.soloCover} innerRef={register?.("cover")} glow={glow} />
        <div className={own.fact}>
          <p className={own.value}>
            {evidence.awayFor} <span>sem tocar</span>
          </p>
          <p className={own.name}>{evidence.artist}</p>
          <p className={styles.who}>
            {evidence.plays} {evidence.plays === 1 ? "audição" : "audições"} desde a volta
          </p>
        </div>
      </div>
      <div className={own.caminho}>
        <div className={own.parada}>
          <i ref={register?.("antes")} aria-hidden="true" />
          <b>{evidence.lastBefore}</b>
          <span>a última vez antes</span>
        </div>
        <div className={own.parada}>
          <i ref={register?.("voltou")} aria-hidden="true" />
          <b>{evidence.firstBack}</b>
          <span>voltou</span>
        </div>
      </div>
    </div>
  );
}

/**
 * O disco do Clássico que voltou: o dia em que saiu, cada dia em que voltou e as
 * faixas. A caneta mede a espera e conta as faixas nos vãos deixados pra ela.
 * Apontar um dia sublinha o que tocou nele; `onPoint` diz à caneta o quê.
 */
export function ProvaVoltaDoClassico({ evidence, playing, glow = false, register, onPoint, day = null }: Lit & {
  evidence: Extract<Evidence, { kind: "volta" }>; onPoint?: (id: string | null) => void; day?: number | null;
}) {
  const aponta = (id: string) => ({ onMouseEnter: () => onPoint?.(id), onMouseLeave: () => onPoint?.(null), onFocus: () => onPoint?.(id), onBlur: () => onPoint?.(null) });
  const resto = evidence.faixas - evidence.tracks.length;
  return (
    <div className={styles.proof}>
      <div className={`${styles.solo} ${own.discoDaVolta}`}>
        <Capa cover={evidence.cover} playing={playing} className={styles.soloCover} innerRef={register?.("cover")} glow={glow} />
        <div className={own.fact}>
          <p className={own.value}>
            {evidence.faixas} de {evidence.total} <span>{evidence.faixas === 1 ? "faixa de volta" : "faixas de volta"}</span>
          </p>
          <p className={own.name}>{evidence.album}</p>
          <p className={styles.who}>{evidence.artist}</p>
        </div>
      </div>
      <div className={own.caminho} data-dias={Math.min(evidence.voltas.length, 4)}>
        <div className={own.parada}>
          <i ref={register?.("saiu")} aria-hidden="true" />
          <b>{evidence.saiuEm}</b>
          <span>o Clássico pôs</span>
        </div>
        <div className={own.diasDaVolta}>{evidence.voltas.map((volta, k) => (
          <button key={volta.dia} type="button" className={own.parada} {...aponta(`dia:${k}`)}>
            <i ref={register?.(`dia:${k}`)} aria-hidden="true" />
            <b>{volta.dia}</b>
            <span>{volta.faixas} {volta.faixas === 1 ? "faixa" : "faixas"}</span>
          </button>
        ))}</div>
      </div>
      <ol className={own.corrida}>
        {evidence.tracks.map((row, order) => (
          <li key={`${row.track}-${order}`} data-off={(day !== null && !row.voltas.includes(day)) || undefined}>
            <span ref={register?.(`faixa:${order}`)} onMouseEnter={() => onPoint?.(`faixa:${order}`)} onMouseLeave={() => onPoint?.(null)}>{splitTrackTitle(row.track).title}</span>
          </li>
        ))}
        {resto > 0 && <li data-off>e mais {resto}</li>}
      </ol>
    </div>
  );
}

/** A estreia: a primeira audição da vida, com a hora e a faixa por onde ele entrou. */
export function ProvaEstreia({ evidence, playing, glow = false, register }: Lit & { evidence: Extract<Evidence, { kind: "debut" }> }) {
  return (
    <div className={styles.proof}>
      <div className={styles.solo}>
        <Capa cover={evidence.cover} playing={playing} className={styles.soloCover} innerRef={register?.("cover")} glow={glow} />
        <div className={own.fact}>
          <p className={own.value}>
            1ª vez <span>por aqui</span>
          </p>
          <p className={own.name}>{evidence.artist}</p>
          <dl className={own.dates}>
            <div data-lit="true">
              <dt>entrou com {splitTrackTitle(evidence.firstTrack).title}</dt>
              <dd ref={register?.("quando")}>{evidence.firstAt}</dd>
            </div>
          </dl>
          <p className={styles.quiet}>
            {evidence.plays} {evidence.plays === 1 ? "audição" : "audições"} desde então
          </p>
        </div>
      </div>
    </div>
  );
}

/** A madrugada: de que hora a que hora, e o que tocou, na ordem. */
export function ProvaMadrugada({ evidence, playing, glow = false, register }: Lit & { evidence: Extract<Evidence, { kind: "night" }> }) {
  const rest = evidence.plays - evidence.steps.length;
  const [day] = evidence.steps[0]?.when.split(" · ") ?? [""];
  return (
    <div className={styles.proof}>
      <div className={styles.solo}>
        <Capa cover={evidence.cover} playing={playing} className={styles.soloCover} innerRef={register?.("cover")} glow={glow} />
        <div className={own.fact}>
          <p className={own.value}>
            {evidence.from}–{evidence.to} <span>{day}</span>
          </p>
          <ol className={own.steps} aria-label="O que tocou de madrugada">
            {evidence.steps.map((step, order) => (
              <li key={`${step.when}-${order}`} ref={register?.(`linha:${order}`)}>
                <span className={styles.when}>{step.when.split(" · ")[1] ?? step.when}</span>
                <span ref={register?.(`nome:${order}`)} className={own.stepTrack}>{splitTrackTitle(step.track).title}</span>
                <span className={styles.who}>{step.artist}</span>
              </li>
            ))}
          </ol>
          <p className={styles.quiet}>
            {evidence.plays} audições seguidas{rest > 0 ? ` · e mais ${rest} depois dessas` : ""}
          </p>
        </div>
      </div>
    </div>
  );
}

/** A maratona: quantas das audições de um dia foram de um artista só, e com quais faixas. */
export function ProvaMaratona({ evidence, playing, lit, glow = false, register }: Lit & { evidence: Extract<Evidence, { kind: "binge" }>; lit: boolean }) {
  const max = evidence.tracks[0]?.plays || 1;
  return (
    <div className={styles.proof}>
      <div className={styles.solo}>
        <Capa cover={evidence.cover} playing={playing} className={styles.soloCover} innerRef={register?.("cover")} glow={glow} />
        <div className={own.fact}>
          <p className={own.value}>
            {evidence.plays} de {evidence.dayTotal} <span>audições em {evidence.day}</span>
          </p>
          <p className={own.name}>{evidence.artist}</p>
          <ol className={`${styles.rows} ${own.spaced}`} data-plain="true">
            {evidence.tracks.map((row, order) => (
              <li key={row.track} ref={register?.(`linha:${order}`)} className={styles.row} data-lit={order === 0 && lit}>
                <span className={styles.rowText}>
                  <span className={styles.rowLabel}>{splitTrackTitle(row.track).title}</span>
                </span>
                <span className={styles.rowValue}>{row.plays}</span>
                <span className={styles.rowBar}>
                  <span ref={order === 0 ? register?.("bar") : undefined} style={{ width: `${(row.plays / max) * 100}%` }} />
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
}

/** A surpresa: os gêneros que dominam a janela e, fora deles, o artista que não conversa com nenhum. */
export function ProvaSurpresa({ evidence, playing, glow = false, register }: Lit & { evidence: Extract<Evidence, { kind: "outlier" }> }) {
  const max = Math.max(...evidence.dominant.map((entry) => entry.share), 1);
  return (
    <div className={styles.proof}>
      <div className={styles.solo}>
        <Capa cover={evidence.cover} playing={playing} className={styles.soloCover} innerRef={register?.("cover")} glow={glow} />
        <ol className={styles.rows} data-plain="true">
          {evidence.dominant.map((entry) => (
            <li key={entry.genre} className={styles.row}>
              <span className={styles.rowText}>
                <span className={styles.rowLabel}>{entry.genre}</span>
              </span>
              <span className={styles.rowValue}>{decimal(entry.share)}%</span>
              <span className={styles.rowBar}>
                <span style={{ width: `${(entry.share / max) * 100}%` }} />
              </span>
            </li>
          ))}
          <li ref={register?.("fora")} className={`${styles.row} ${own.apart}`} data-lit="true">
            <span className={styles.rowText}>
              <span ref={register?.("fora:genero")} className={styles.rowLabel}>{evidence.genre}</span>
              <span ref={register?.("fora:quem")} className={styles.rowSub}>{evidence.artist}</span>
            </span>
            <span className={styles.rowSub}>
              {evidence.plays} {evidence.plays === 1 ? "audição" : "audições"}
            </span>
            <span className={styles.rowNote}>fora de tudo isso</span>
          </li>
        </ol>
      </div>
    </div>
  );
}
