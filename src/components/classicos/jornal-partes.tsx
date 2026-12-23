"use client";

/* As peças da folha do Clássico: o nome do jornal, a tabela, a crítica, as edições, a pilha. */

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { motion } from "framer-motion";
import { coverProxyUrl } from "@/lib/cover";
import { readTint } from "@/lib/cover-tint";
import { albumFraction, discoNaOrdem, type AlbumState, type ClassicsView } from "@/modules/classics/application/classics-view";
import { fechouNaOrdem } from "@/modules/classics/domain/progress";
import { COLLECTION_SHELVES, SHELF_LABEL, type CollectionShelf } from "@/modules/classics/domain/catalog";
import { capaTipografica, carrega, cenaParada, folhaDe, imprime, tintaDe, type Fonte } from "./foto";
import { estadoTexto } from "./cartao-mes";
import { MOLA, Roda, dois, familia, reduzido } from "./kit";
import styles from "./jornal.module.css";

/** O nome do jornal ocupa o espaço entre as orelhas. */
export function Masthead() {
  const ref = useRef<HTMLHeadingElement>(null), t = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const mh = ref.current, span = t.current; if (!mh || !span) return;
    const mede = () => { mh.style.fontSize = "100px"; const w = span.getBoundingClientRect().width, W = mh.clientWidth; mh.style.fontSize = `${Math.min(150, ((100 * W) / Math.max(w, 1)) * 0.97).toFixed(1)}px`; };
    mede(); void document.fonts?.ready.then(mede);
    const ro = new ResizeObserver(mede); ro.observe(mh);
    return () => ro.disconnect();
  }, []);
  return <h1 ref={ref} className={styles.masthead}><span ref={t}>O Clássico</span></h1>;
}

/**
 * Texto da matéria com as faixas citadas viradas botão: a caneta liga a citação ao boletim.
 * Cada faixa vira botão uma vez só por trecho: o mesmo nome de novo costuma ser outra
 * coisa ("Stronger usa Harder, Better, Faster, Stronger", a do Daft Punk).
 */
export function Citado({ texto, tracks, onCita }: { texto: string; tracks: Array<{ name: string }>; onCita: (i: number, el: HTMLElement) => void }) {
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

/** Os risquinhos da semana, um por disco inteiro: quatro em pé e um atravessado; o de hoje é da caneta. */
export function Risquinhos({ discos, hoje }: { discos: number; hoje: boolean }) {
  const antes = useRef(discos);
  const novo = discos > antes.current; antes.current = discos;
  const mostrados = Math.min(discos, 10);
  return <svg className={styles.risq} viewBox="0 0 130 34" aria-hidden="true">{Array.from({ length: mostrados }, (_, k) => {
    const g = Math.floor(k / 5), p = k % 5, x0 = 4 + g * 44, ehHoje = hoje && k === mostrados - 1;
    const d = p < 4 ? `M${x0 + p * 9 + 1} 4 L${x0 + p * 9 - 1} 30` : `M${x0 - 5} 26 L${x0 + 33} 8`;
    return <path key={k} d={d} fill="none" stroke={ehHoje ? "#f3d31b" : "currentColor"} strokeWidth={ehHoje ? 5 : 2.6} strokeLinecap="round" className={ehHoje && novo ? styles.novo : undefined} />;
  })}</svg>;
}

type Prateleira = CollectionShelf | "andamento";

/** A tabela das coleções, em prateleiras, com a estante de lombadas; quem sobe de posição desliza pro lugar novo. */
export function Tabela({ view, fechouHoje, onTroca }: { view: ClassicsView; fechouHoje: string | null; onTroca: () => void }) {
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
          <td><span className={styles.estante}>{c.albums.map((a) => <Lombada key={a.key} albumKey={a.key} titulo={a.title} capa={a.artworkUrl} state={a.state} tique={discoNaOrdem(a.state) ? tique : null} fechouHoje={a.key === fechouHoje} />)}</span></td>
        </tr>); })}</tbody></table></div>
  </section>;
}

/** Uma lombada: enche na cor da capa conforme o disco foi ouvido. */
function Lombada({ albumKey, titulo, capa, state, tique, fechouHoje }: { albumKey: string; titulo: string; capa: string | null; state: AlbumState; tique: ReactNode; fechouHoje: boolean }) {
  const [cor, setCor] = useState<string | null>(null);
  useEffect(() => { let alive = true; void carrega(coverProxyUrl(capa)).then((img) => { if (alive && img) setCor(tintaDe(readTint(img))); }); return () => { alive = false; }; }, [capa]);
  const q = albumFraction(state);
  return <span className={styles.lomb} data-lomb={albumKey} data-nada={q ? undefined : true} style={{ "--c": cor ?? "#3a3732", "--q": `${Math.round(q * 100)}%` } as CSSProperties} title={`${titulo}${state ? `: ${estadoTexto(state)}` : ""}`}>{tique}<Roda semente={`lomb:${albumKey}`} ativo={fechouHoje} folga={7} espessura={2.2} atraso={1.6} cor="var(--preto)" /></span>;
}

/** As edições anteriores: cada dia na cor do disco, com a foto impressa até onde tu ouviu. */
const NOTAS = ["fraco", "tem seus momentos", "bom", "ótimo", "obra-prima"];

/** A crítica do leitor: aparece quando o disco fecha; depois de publicada, dá pra reescrever. */
export function Critica({ albumKey, title, review, onSalvar, soLer }: { albumKey: string; title: string; review: ClassicsView["today"]["review"]; onSalvar: (albumKey: string, rating: number, comment: string) => Promise<boolean>; soLer?: boolean }) {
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

/** "Ouvi distraído": devolve o disco pra fila, sem mexer no placar do dia; devolvido, dá pra desfazer. */
export function Devolver({ devolvido, onDevolver }: { devolvido: boolean; onDevolver: (devolvido: boolean) => Promise<boolean> }) {
  const [indo, setIndo] = useState(false), [falhou, setFalhou] = useState(false);
  const manda = async () => { setIndo(true); setFalhou(false); const ok = await onDevolver(!devolvido); setIndo(false); setFalhou(!ok); };
  return <p className={styles.devolver}>
    {devolvido && <span>Devolvido pra fila: ele volta ao jornal daqui a uma semana ou mais.</span>}
    <button type="button" className={styles.edicao2} disabled={indo} onClick={() => void manda()} title={devolvido ? undefined : "O placar de hoje fica como está, e o disco volta outro dia"}>{indo ? "anotando…" : devolvido ? "desfazer" : "ouvi distraído, devolver pra fila"}</button>
    {falhou && <span role="alert">não deu agora, tenta de novo</span>}
  </p>;
}

/** O estado de uma edição de hoje, do jeito que a pilha e as abas contam. */
const estadoHoje = (e: ClassicsView["today"]): AlbumState => {
  const n = e.edition?.tracks.length ?? 0, heard = e.progress.heard.length;
  return e.progress.tacada ? "tacada" : fechouNaOrdem(e.progress) ? "ordem" : e.progress.complete ? "inteiro" : heard ? { heard, total: n } : null;
};

/** As duas edições de hoje, lado a lado: a aberta fica impressa em negativo; a outra, um clique. */
export function Edicoes({ view, onVer, rotulo }: { view: ClassicsView; onVer: (slot: number) => void; rotulo: string }) {
  const edicoes = [view.today, ...(view.outra ? [view.outra] : [])].sort((x, y) => x.slot - y.slot);
  return <nav id="classicos-edicoes" className={styles.edicoes} data-prensa="fio" aria-label={rotulo}>
    {edicoes.map((e) => { const aberta = e.slot === view.today.slot, estado = estadoTexto(estadoHoje(e), e.edition?.tracks.length ?? 1); return (
      <button key={e.slot} type="button" aria-pressed={aberta} onClick={() => { if (!aberta) onVer(e.slot); }}>
        <b>{e.slot > 0 ? "2ª edição" : "1ª edição"} · nº {e.editionNo}</b>
        <span>{e.album.title}</span>
        <small>{e.album.artist}{estado ? ` · ${estado}` : ""}</small>
      </button>); })}
  </nav>;
}

/** De volta à vitrola: os discos que já passaram e tocaram de novo hoje. Uma nota de rodapé, sem placar; o que terminou hoje um disco pela metade diz isso. */
export function Vitrola({ voltas }: { voltas: ClassicsView["voltas"] }) {
  return <section className={styles.vitrola} aria-label="De volta à vitrola">
    <h3>De volta à vitrola</h3>
    <ul>{voltas.map((v, i) => (
      <motion.li key={v.albumKey} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ ...MOLA, delay: i * 0.06 }}>
        <i style={{ backgroundImage: v.artworkUrl ? `url("${coverProxyUrl(v.artworkUrl)}")` : undefined }} aria-hidden="true" />
        <span><b>{v.title}</b> {v.fechou ? `fechou hoje, ${v.fechou.comecado ? "começado" : "saiu"} em ${dois(Number(v.fechou.dia.slice(8)))}/${v.fechou.dia.slice(5, 7)}` : v.inteiro ? "inteiro de novo" : v.faixas === 1 ? "uma faixa, hoje" : `${v.faixas} faixas, hoje`}</span>
      </motion.li>
    ))}</ul>
  </section>;
}

/** As últimas edições, empilhadas: cada uma abre a folha daquele dia; as de hoje trocam a aba. */
export function Pilha({ view, hojeQ, noite, onVer, onAbrir }: { view: ClassicsView; hojeQ: number; noite: boolean; onVer: (slot: number) => void; onAbrir: (dayKey: string, slot?: number) => void }) {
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
    {discoNaOrdem(item.state) && <span className={styles.ex}>extra</span>}
    {item.rating && <div className={styles.nota} role="img" aria-label={`${item.rating} de 5 estrelas`}>{"★".repeat(item.rating)}<span>{"★".repeat(5 - item.rating)}</span></div>}
    {onAbrir && <button type="button" className={styles.abreEd} onClick={onAbrir} aria-label={`Ler a edição de ${rotulo}, nº ${item.editionNo}: ${item.headline}`} />}
  </article>;
}
