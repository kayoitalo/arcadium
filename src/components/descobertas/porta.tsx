"use client";

import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from "framer-motion";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent } from "react";
import { Capa, PenLayer, Resposta, Respostas } from "@/components/amigo/fala";
import { band, circle, frame, travel } from "@/components/amigo/gestures";
import { boxOf, textLines } from "@/components/amigo/measure";
import type { TraceGesture } from "@/components/amigo/trace";
import { useCoverTint } from "@/components/amigo/use-cover-tint";
import { usePen } from "@/components/amigo/use-pen";
import { usePulse } from "@/components/amigo/use-pulse";
import { useSound } from "@/components/amigo/use-sound";
import { MOLA } from "@/components/classicos/kit";
import { privateFetch } from "@/lib/http/private-fetch";
import { editionlessTitle, recordingText } from "@/lib/music/recording-match";
import { cleanTitle } from "@/lib/music/track-title";
import type { PortaNaTela, PortasDoDisco } from "@/modules/classics/application/portas";
import type { TipoDePorta } from "@/modules/classics/domain/portas";
import styles from "./porta.module.css";

const TIPO: Record<TipoDePorta, string> = { trecho: "o trecho veio daqui", usou: "usou um pedaço", regravou: "também gravou", antes: "gravou antes", mesmo: "saiu do mesmo pedaço", parecida: "soa parecido", mesa: "o mesmo produtor" };
const NUMEROS = ["", "uma", "duas", "três", "quatro", "cinco", "seis", "sete"];
const SEM_COR = "118 110 96";
// rolar a página por baixo do mouse parado não troca de porta
const mexeu = (event: MouseEvent) => event.movementX !== 0 || event.movementY !== 0;
const chave = (nome: string) => recordingText(editionlessTitle(nome));

async function pede<T>(url: string, corpo?: unknown): Promise<T> {
  const response = await privateFetch(url, corpo ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo) } : { cache: "no-store" });
  const data = await response.json().catch(() => null);
  if (!response.ok) throw new Error(data?.error ?? "");
  return data as T;
}

/**
 * A porta: a capa de um disco que a pessoa amou no Clássico, entreaberta, com
 * a luz do próximo disco vazando. A caneta circula a faixa de onde ela sai e
 * puxa a linha até lá. Sem disco amado, ou sem porta, não ocupa lugar.
 */
export function Porta() {
  const [data, setData] = useState<PortasDoDisco | null>(null);
  const [trocando, setTrocando] = useState(false);
  const buscar = useCallback(async (disco?: string) => {
    setTrocando(true);
    // sem resposta, a tela continua com o que tinha
    await pede<{ portas: PortasDoDisco | null }>(`/api/portas${disco ? `?disco=${encodeURIComponent(disco)}` : ""}`).then(({ portas }) => { if (portas) setData(portas); }).catch(() => undefined);
    setTrocando(false);
  }, []);
  useEffect(() => { void buscar(); }, [buscar]);
  if (!data) return null;
  const { outros, disco } = data, proximo = outros.length > 1 ? outros[(outros.findIndex((outro) => outro.key === disco.key) + 1) % outros.length] : null;
  return <Cena key={disco.key} data={data} proximo={proximo && { titulo: proximo.title, ir: () => void buscar(proximo.key), ocupado: trocando }} />;
}

function Cena({ data: { disco, portas }, proximo }: { data: PortasDoDisco; proximo: { titulo: string; ir: () => void; ocupado: boolean } | null }) {
  const reduced = Boolean(useReducedMotion()), router = useRouter(), mola = reduced ? { duration: 0 } : MOLA;
  const [at, setAt] = useState(0), [perto, setPerto] = useState(false);
  const [guardadas, setGuardadas] = useState(() => new Set(portas.filter((porta) => porta.guardada).map((porta) => porta.id)));
  const [aviso, setAviso] = useState<string | null>(null), [ocupado, setOcupado] = useState<"trecho" | "guardar" | null>(null);
  const [entrando, setEntrando] = useState<{ x: number; y: number } | null>(null);
  const trechos = useRef(new Map<string, string>()), viva = useRef(true);
  useEffect(() => { viva.current = true; return () => { viva.current = false; }; }, []);
  const porta = portas[at], cor = useCoverTint(porta.capa) ?? SEM_COR;

  const palco = useRef<HTMLElement>(null), lugar = useRef<HTMLDivElement>(null), numero = useRef<HTMLSpanElement>(null), origem = useRef<HTMLSpanElement>(null);
  const faixas = useRef(new Map<string, HTMLElement>());
  const sound = useSound(), signal = usePulse(palco, sound.playing, sound.read), tocando = sound.playing && sound.current === trechos.current.get(porta.id);

  // a mão em cima gira a cena devagar, como quem espia de outro ângulo
  const mx = useMotionValue(0.5), my = useMotionValue(0.45), sx = useSpring(mx, { stiffness: 70, damping: 17 }), sy = useSpring(my, { stiffness: 70, damping: 17 });
  const rotateY = useTransform(sx, [0, 1], [11, -11]), rotateX = useTransform(sy, [0, 1], [-4, 5]);

  const pen = usePen(palco, (origin) => {
    const gestures: TraceGesture[] = [];
    if (numero.current) {
      const { lines, size } = textLines(numero.current, origin), { strokes, width } = band(lines, size);
      gestures.push({ id: "portas:numero", layer: "under", strokes, width, cap: "butt" });
    }
    const daLista = porta.faixa ? faixas.current.get(chave(porta.faixa)) : undefined, alvo = daLista ?? origem.current, id = `porta:${porta.id}`;
    const vao = lugar.current && boxOf(lugar.current, origin);
    if (alvo) {
      const box = boxOf(alvo, origin);
      gestures.push({ id, layer: "over", strokes: [circle(box, id, 7, { exponent: 3 })], width: 2, cap: "round" });
      // a linha só cruza a tela quando a lista está ao lado da porta
      if (daLista && vao && box.left + box.width + 24 < vao.left) gestures.push({ id: `${id}:fio`, layer: "over", width: 2, cap: "round",
        strokes: [travel({ x: box.left + box.width + 12, y: box.top + box.height / 2 }, { x: vao.left - 6, y: vao.top + vao.height * 0.42 }, id)] });
    }
    const wave = tocando && vao ? { base: frame(vao, 14), amp: Math.min(18, vao.width * 0.05), outwardFrom: { x: vao.left + vao.width / 2, y: vao.top + vao.height / 2 }, width: 2 } : null;
    return { gestures, wave, notes: [] };
  }, `${disco.key}|${porta.id}|${tocando ? "som" : ""}`);

  const ir = (n: number) => { if (n !== at) { sound.stop(); setAviso(null); setAt(n); } };
  const setas = (event: KeyboardEvent) => {
    const passo = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!passo) return;
    event.preventDefault();
    const next = (at + passo + portas.length) % portas.length;
    ir(next);
    (event.currentTarget.children[next] as HTMLElement | undefined)?.focus();
  };

  const ouvir = async () => {
    const sabida = trechos.current.get(porta.id);
    if (sabida) { sound.toggle(sabida); return; }
    setOcupado("trecho"); setAviso(null);
    try {
      const { url } = await pede<{ url: string | null }>(`/api/portas?trecho=${encodeURIComponent(porta.id)}`);
      if (!viva.current) return;
      if (url) { trechos.current.set(porta.id, url); sound.toggle(url); } else setAviso("Essa não tem trecho na loja.");
    } catch { if (viva.current) setAviso("O trecho não veio agora. Tenta de novo."); }
    if (viva.current) setOcupado(null);
  };
  const guardar = async () => {
    const guardada = !guardadas.has(porta.id);
    setOcupado("guardar"); setAviso(null);
    try {
      await pede("/api/portas", { id: porta.id, guardada });
      setGuardadas((antes) => { const novas = new Set(antes); if (guardada) novas.add(porta.id); else novas.delete(porta.id); return novas; });
    } catch (error) { setAviso((error as Error).message || "Não consegui guardar agora."); }
    if (viva.current) setOcupado(null);
  };
  /** Atravessa: a cor do disco toma a tela enquanto a edição dele é achada, e a escuta abre do outro lado. */
  const entrar = async (event: MouseEvent) => {
    if (entrando || !porta.disco) return;
    const vao = lugar.current?.getBoundingClientRect();
    sound.stop(); setAviso(null);
    setEntrando(vao ? { x: vao.left + vao.width / 2, y: vao.top + vao.height / 2 } : { x: event.clientX, y: event.clientY });
    try {
      const source = { kind: "door", id: porta.id };
      const { editions } = await pede<{ editions: Array<{ collectionId: string }> }>("/api/album-journeys", { action: "EDITIONS", source });
      if (!editions.length) throw new Error("Esse disco não está na loja daqui pra ouvir inteiro.");
      const { sessionId } = await pede<{ sessionId: string }>("/api/album-journeys", { action: "BEGIN", source, collectionId: editions[0].collectionId, requestKey: crypto.randomUUID() });
      if (viva.current) router.push(`/discovery?session=${encodeURIComponent(sessionId)}`);
    } catch (error) {
      if (!viva.current) return;
      setEntrando(null);
      setAviso((error as Error).message || "Essa porta emperrou. Tenta de novo.");
    }
  };

  const donas = new Map<string, number>();
  portas.forEach((item, n) => { if (item.faixa && !donas.has(chave(item.faixa))) donas.set(chave(item.faixa), n); });
  const quantas = NUMEROS[portas.length], desde = porta.faixa ? cleanTitle(porta.faixa) : porta.quem;
  return (
    <section ref={palco} className={styles.porta} aria-label={`Portas de ${disco.title}`} style={{ "--cor": cor } as CSSProperties}
      onPointerMove={(event) => { if (event.pointerType !== "mouse" || reduced) return; const box = event.currentTarget.getBoundingClientRect(); mx.set((event.clientX - box.left) / box.width); my.set((event.clientY - box.top) / box.height); }}
      onPointerLeave={() => { mx.set(0.5); my.set(0.45); }}>
      <motion.div className={styles.clarao} aria-hidden="true" initial={false} animate={{ backgroundColor: `rgb(${cor.split(" ").join(", ")})`, opacity: perto ? 0.46 : 0.3 }} transition={mola} />
      <header>
        <p className={styles.quieto}>{disco.nota ? <>você deu <span aria-label={`${disco.nota} de 5 estrelas`}>{"★".repeat(disco.nota)}</span></> : `tua favorita: ${cleanTitle(disco.favoritas[0] ?? "")}`}</p>
        <h2>{disco.title} deixou <span ref={numero} data-marked={pen.started.has("portas:numero")}>{quantas}</span> {portas.length === 1 ? "aberta." : "abertas."}</h2>
        {proximo && <button type="button" className={styles.outro} onClick={proximo.ir} disabled={proximo.ocupado}>abrir {proximo.titulo} →</button>}
      </header>

      <ol className={styles.faixas} aria-label={`Faixas de ${disco.title}`}>
        {disco.faixas.map((nome, i) => {
          const dona = donas.get(chave(nome)), on = Boolean(porta.faixa && chave(porta.faixa) === chave(nome));
          return <li key={`${i}-${nome}`} data-tem={dona !== undefined} data-on={on}>
            {dona === undefined ? <span>{cleanTitle(nome)}</span>
              : <button type="button" ref={(node) => { if (node) faixas.current.set(chave(nome), node); else faixas.current.delete(chave(nome)); }}
                  onMouseMove={(event) => !on && mexeu(event) && ir(dona)} onFocus={() => !on && ir(dona)} onClick={() => !on && ir(dona)}>{cleanTitle(nome)}</button>}
          </li>;
        })}
      </ol>

      <div className={styles.cena}>
        <div ref={lugar} className={styles.lugar} data-entra={Boolean(porta.disco)} onPointerEnter={() => setPerto(true)} onPointerLeave={() => setPerto(false)} onClick={(event) => void entrar(event)}>
          <motion.div className={styles.mundo} style={reduced ? undefined : { rotateY, rotateX }}>
            <motion.div className={styles.chao} aria-hidden="true" initial={false} animate={{ scaleX: perto ? 1.5 : 1 }} transition={mola} />
            <div className={styles.vao}>
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.div key={porta.id} className={styles.dentro} initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: perto ? 0.98 : 0.9, opacity: 1 }} exit={{ scale: 1.1, opacity: 0 }} transition={mola}>
                  <Capa cover={{ url: porta.capa, title: porta.disco ?? porta.titulo, artist: porta.artista }} eager />
                </motion.div>
              </AnimatePresence>
              <motion.div className={styles.folha} initial={{ rotateY: -5 }} animate={{ rotateY: entrando ? -128 : perto ? -104 : -62 }} transition={reduced ? { duration: 0 } : { ...MOLA, stiffness: MOLA.stiffness * 0.5 }}>
                <Capa cover={{ url: disco.coverUrl, title: disco.title, artist: disco.artist }} eager /><i />
              </motion.div>
            </div>
          </motion.div>
        </div>
      </div>

      <div className={styles.lado} aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={porta.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={mola}>
            <p className={styles.quieto}>{TIPO[porta.tipo]} · <span ref={origem}>{desde}</span></p>
            <h3>{cleanTitle(porta.titulo)}</h3>
            <p className={styles.de}>{porta.artista}{porta.disco && porta.tipo !== "mesa" && <>, <em>{cleanTitle(porta.disco)}</em></>}{porta.ano ? `, ${porta.ano}` : ""}{porta.naEstante && <b> · já na tua estante</b>}</p>
          </motion.div>
        </AnimatePresence>
        <Respostas inline label="O que fazer com esta porta">
          {porta.disco && <Resposta primary onClick={(event?: unknown) => void entrar(event as MouseEvent)} disabled={Boolean(entrando)}>entrar por aqui</Resposta>}
          {porta.tipo !== "mesa" && <Resposta onClick={() => void ouvir()} disabled={ocupado === "trecho"} pressed={tocando}>{ocupado === "trecho" ? "buscando…" : tocando ? "parar" : "ouvir um trecho"}</Resposta>}
          {porta.tipo !== "mesa" && <Resposta onClick={() => void guardar()} disabled={ocupado === "guardar"} pressed={guardadas.has(porta.id)}>{guardadas.has(porta.id) ? "guardado ✓" : "guardar"}</Resposta>}
        </Respostas>
        {(aviso || sound.error) && <p className={styles.aviso} role="alert">{aviso ?? sound.error}</p>}
      </div>

      {portas.length > 1 && <nav className={styles.frestas} aria-label="As outras portas" onKeyDown={setas}>
        {portas.map((item, n) => <Fresta key={item.id} porta={item} on={n === at} onOpen={() => ir(n)} />)}
      </nav>}
      <PenLayer pen={pen} signal={signal} reduced={reduced} />
      <AnimatePresence>
        {entrando && <motion.div className={styles.travessia} role="status" initial={{ clipPath: `circle(0px at ${entrando.x}px ${entrando.y}px)` }} animate={{ clipPath: `circle(160vmax at ${entrando.x}px ${entrando.y}px)` }}
          exit={{ clipPath: `circle(0px at ${entrando.x}px ${entrando.y}px)` }} transition={reduced ? { duration: 0 } : { type: "spring", stiffness: 42, damping: 16 }}>
          <span>{cleanTitle(porta.disco ?? porta.titulo)}</span>
        </motion.div>}
      </AnimatePresence>
    </section>
  );
}

/** Uma porta quase fechada: o fio de luz na cor do disco que está atrás. */
function Fresta({ porta, on, onOpen }: { porta: PortaNaTela; on: boolean; onOpen: () => void }) {
  const cor = useCoverTint(porta.capa) ?? SEM_COR;
  return <button type="button" aria-pressed={on} style={{ "--cor": cor } as CSSProperties} onMouseMove={(event) => !on && mexeu(event) && onOpen()} onFocus={onOpen} onClick={onOpen}>
    <i aria-hidden="true" /><span><b>{porta.artista}</b>{TIPO[porta.tipo]}</span>
  </button>;
}
