"use client";

import { useReducedMotion } from "framer-motion";
import { useCallback, useEffect, useRef, useState } from "react";
import { Aviso } from "@/components/amigo/aviso";
import { Capa, Fala, PenLayer, Resposta, Respostas } from "@/components/amigo/fala";
import { band, circle, frame } from "@/components/amigo/gestures";
import { boxOf, textLines } from "@/components/amigo/measure";
import { Risquinhos } from "@/components/amigo/risquinhos";
import type { TraceGesture } from "@/components/amigo/trace";
import { usePen } from "@/components/amigo/use-pen";
import { deliverCard, renderCard } from "@/components/conversa/cartao";
import { privateFetch } from "@/lib/http/private-fetch";
import type { YearReview } from "@/modules/statistics/application/year-review";
import { doorWords, type YearChapter } from "@/modules/statistics/domain/year-chapters";
import styles from "./teu-ano.module.css";
import { ClassificacaoDoAno, Classicos, FitaDoAno, FotoDoArtista, ReguaMeses, Relogio } from "./desenhos";
import { Corredor } from "./corredor";
import { cleanTitle } from "@/lib/music/track-title";

const count = (value: number) => value.toLocaleString("pt-BR");

/**
 * Teu ano, em capítulos: uma tela por vez, como quem conta uma história.
 * Cada capítulo é a fala dele com a prova; a caneta grifa a frase e
 * circula o número. "e depois?" passa, as setas também. Nada toca sozinho
 * e nada passa sozinho: o ritmo é de quem lê.
 */
export function TeuAno() {
  const reduced = Boolean(useReducedMotion());
  const [data, setData] = useState<YearReview | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  /** O ano escolhido; null deixa o servidor abrir no da vez. */
  const [ano, setAno] = useState<number | null>(null);
  const [at, setAt] = useState(0);
  /** Em que porta do corredor a pessoa está. */
  const [door, setDoor] = useState(0);
  const [card, setCard] = useState<"idle" | "busy" | "saved" | "failed">("idle");
  const stage = useRef<HTMLDivElement>(null);
  const mark = useRef<HTMLSpanElement>(null);
  const proof = useRef<HTMLElement>(null);
  const headline = useRef<HTMLHeadingElement>(null);
  const silence = useRef<ArrayLike<number> | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    privateFetch(ano === null ? "/api/year" : `/api/year?ano=${ano}`, { signal: controller.signal, cache: "no-store" })
      .then((response) => { if (!response.ok) throw new Error(`year ${response.status}`); return response.json() as Promise<YearReview>; })
      .then((payload) => { if (!controller.signal.aborted) setData(payload); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [attempt, ano]);

  const trocarAno = (next: number) => {
    setData(null);
    setAt(0);
    setDoor(0);
    setCard("idle");
    setAno(next);
  };

  const chapters = data?.chapters ?? [];
  const chapter: YearChapter | undefined = chapters[at];
  const corridor = chapter?.proof.kind === "corridor" ? chapter.proof : null;
  const last = at >= chapters.length - 1;
  const ink = `ano:${data?.year ?? ""}:${chapter?.id ?? ""}`;

  const pen = usePen(stage, (origin) => {
    const gestures: TraceGesture[] = [];
    if (mark.current) {
      const { lines, size } = textLines(mark.current, origin);
      if (lines.length > 0) {
        const { strokes, width } = band(lines, size);
        gestures.push({ id: `${ink}:grifo`, layer: "under", strokes, width, cap: "butt" });
      }
    }
    if (proof.current) {
      const box = boxOf(proof.current, origin);
      // número, ele circula; capa, ele emoldura por fora, como a foto do retrato: círculo cortaria a arte
      const stroke = chapter?.proof.kind === "cover" ? frame(box, 8) : circle(box, ink, 12);
      gestures.push({ id: `${ink}:prova`, layer: "over", strokes: [stroke], width: 2, cap: "round" });
    }
    return { gestures, wave: null, notes: [] };
  }, ink);

  const go = useCallback((next: number) => {
    setAt(Math.max(0, Math.min(chapters.length - 1, next)));
    setCard("idle");
    // o capítulo novo começa do topo, e quem usa leitor de tela ouve a frase nova
    requestAnimationFrame(() => headline.current?.focus({ preventScroll: true }));
  }, [chapters.length]);

  const walk = useCallback((next: number) => {
    setDoor(next);
    setCard("idle");
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.defaultPrevented) return;
      const target = event.target instanceof Element ? event.target : null;
      if (target?.closest("input, textarea, select, button, a, summary, [contenteditable='true']")) return;
      if (event.key === "ArrowRight") { event.preventDefault(); go(at + 1); }
      else if (event.key === "ArrowLeft") { event.preventDefault(); go(at - 1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [at, go]);

  const keep = useCallback(async () => {
    if (!chapter || !data || card === "busy") return;
    setCard("busy");
    try {
      // no corredor, o cartão é da porta em que se está
      const here = corridor?.doors[door], words = here && doorWords(here);
      const covers = here ? [{ url: here.coverUrl, title: here.title, artist: here.artist }] : chapter.proof.kind === "classics" ? chapter.proof.cinco.slice(0, 2).map((disco) => ({ url: disco.coverUrl, title: disco.title, artist: disco.artist })) : chapter.proof.kind === "cover" ? [{ url: chapter.proof.coverUrl, title: chapter.proof.title, artist: chapter.proof.artist }] : [];
      const file = await renderCard({ window: `${data.year} · ${words?.month ?? chapter.title}`, headline: words?.headline ?? chapter.headline, narrative: words?.narrative ?? chapter.narrative, marks: words ? [] : [chapter.mark], covers },
        getComputedStyle(document.body).fontFamily);
      setCard((await deliverCard(file)) === "saved" ? "saved" : "idle");
    } catch {
      setCard("failed");
    }
  }, [card, chapter, corridor, data, door]);

  if (failed && !data) {
    return <Aviso headline="Me perdi no teu ano." narrative="Deu erro do meu lado juntando os meses. Tenta de novo?">
      <Resposta onClick={() => setAttempt((value) => value + 1)}>tenta de novo</Resposta>
    </Aviso>;
  }
  if (!data) return <Aviso waiting planta="ano" headline={ano === null ? "Peraí, tô juntando teu ano." : `Peraí, tô juntando ${ano}.`} />;
  if (!chapter) {
    return <Aviso headline="Ainda não tem ano pra contar." narrative="Quando tiver música tua por aqui, eu volto com os capítulos.">
      <Resposta href="/overview">voltar pra conversa</Resposta>
    </Aviso>;
  }

  const { proof: evidence } = chapter;
  return (
    <div ref={stage} className={styles.stage}>
      {(data.years?.length ?? 0) > 1 && (
        <nav className={styles.anos} aria-label="Anos">
          {data.years.map((year) => (
            <button key={year} type="button" onClick={() => trocarAno(year)} disabled={year === data.year} aria-current={year === data.year ? "true" : undefined}>{year}</button>
          ))}
        </nav>
      )}
      {/* a fita do ano no lugar das barrinhas: o disco de cada mês, e o mês do capítulo aceso */}
      {data.months?.length > 0 && <FitaDoAno months={data.months} lit={corridor ? corridor.doors[door]?.month : chapter.month} />}
      <nav className={styles.capitulos} aria-label={`Capítulo ${at + 1} de ${chapters.length}`}>
        {chapters.map((item, index) => (
          <button key={item.id} type="button" onClick={() => go(index)} aria-current={index === at ? "step" : undefined}
            data-state={index < at ? "lido" : index === at ? "agora" : "depois"}>{item.title}</button>
        ))}
      </nav>
      {corridor ? <section aria-live="polite">
        <Corredor year={String(data.year)} doors={corridor.doors} at={Math.min(door, corridor.doors.length - 1)} onWalk={walk} headlineRef={headline} reduced={reduced} />
      </section> : <section key={chapter.id} className={styles.chapter} aria-live="polite">
        <Fala level={1} window={`${data.year}${data.ongoing ? ", até aqui" : ""} · ${chapter.title}`} headline={chapter.headline} narrative={chapter.narrative}
          mark={[chapter.mark]} markRef={mark} headlineRef={headline} marked={pen.started.has(`${ink}:grifo`)} className={styles.fala} />
        <div className={styles.proof}>
          {evidence.kind === "number" && <figure className={styles.number}>
            {evidence.artist && <FotoDoArtista name={evidence.artist} />}
            <strong ref={proof as React.RefObject<HTMLElement>}>{count(evidence.value)}</strong>
            <figcaption>{evidence.label}</figcaption>
          </figure>}
          {evidence.kind === "hour" && (evidence.hours.length === 24
            ? <Relogio hours={evidence.hours} peak={evidence.hour} proofRef={proof} />
            : <figure className={styles.number}>
              <strong ref={proof as React.RefObject<HTMLElement>}>{String(evidence.hour).padStart(2, "0")}h</strong>
              <figcaption>a hora que mais toca</figcaption>
            </figure>)}
          {evidence.kind === "race" && <ClassificacaoDoAno genre={evidence.genre} from={evidence.from} to={evidence.to} months={evidence.months} lanes={evidence.lanes} proofRef={proof} />}
          {evidence.kind === "months" && <ReguaMeses plays={evidence.plays} month={evidence.month} value={evidence.value} through={data.months?.length || 12} proofRef={proof} />}
          {evidence.kind === "cover" && <figure className={styles.record}>
            <Capa cover={{ url: evidence.coverUrl, title: evidence.title, artist: evidence.artist }} className={styles.cover} innerRef={proof as React.RefObject<HTMLDivElement>} glow eager />
            <figcaption>
              <span className={styles.recordTitle}>{cleanTitle(evidence.title)}</span>
              <span className={styles.recordArtist}>{evidence.artist}</span>
              <span className={styles.tally}>
                <Risquinhos count={evidence.tally} lit={pen.done.has(`${ink}:prova`)} label={evidence.tallyLabel} />
                <span data-lit={pen.done.has(`${ink}:prova`)}>{evidence.tallyLabel}</span>
              </span>
            </figcaption>
          </figure>}
          {evidence.kind === "classics" && <Classicos {...evidence} proofRef={proof} />}
        </div>
      </section>}
      <Respostas label="Capítulos">
        {at > 0 && <Resposta onClick={() => go(at - 1)} hint="←">volta</Resposta>}
        {last
          ? <Resposta href="/overview" primary>voltar pra conversa</Resposta>
          : <Resposta onClick={() => go(at + 1)} hint="→" primary>e depois?</Resposta>}
        <Resposta onClick={() => void keep()} disabled={card === "busy"}>
          {card === "busy" ? "montando o cartão…" : card === "saved" ? "cartão salvo ✓" : card === "failed" ? "não deu. tenta de novo" : "guarda esse"}
        </Resposta>
      </Respostas>
      <PenLayer pen={pen} signal={silence} reduced={reduced} />
    </div>
  );
}
