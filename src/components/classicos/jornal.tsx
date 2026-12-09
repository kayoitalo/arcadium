"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { coverProxyUrl } from "@/lib/cover";
import { readTint } from "@/lib/cover-tint";
import { privateFetch } from "@/lib/http/private-fetch";
import type { AlbumState, ClassicsView } from "@/modules/classics/application/classics-service";
import { CLASSIC_GENRES, GENRE_LABEL, type ClassicGenre } from "@/modules/classics/domain/catalog";
import { Caneta, curva, roda, traco, uniao, type Rect } from "./caneta";
import { Flap } from "./flap";
import { FotoDoDia, capaTipografica, carrega, cenaParada, folhaDe, imprime, pinta, tintaDe, type Fonte } from "./foto";
import styles from "./jornal.module.css";

const POLL_MS = 30_000;
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const dois = (n: number) => String(n).padStart(2, "0");
const reduzido = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const familia = () => (typeof document !== "undefined" ? getComputedStyle(document.body).fontFamily : "sans-serif");

/** A aba dos clássicos: busca o jornal do dia e pergunta de novo enquanto a aba está à vista. */
export function Jornal() {
  const [view, setView] = useState<ClassicsView | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const pediuMateria = useRef(false);

  const carregar = useCallback(async (init?: RequestInit) => {
    try {
      const response = await privateFetch("/api/classics", { cache: "no-store", ...init });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload) throw new Error(payload?.error ?? "O jornal não saiu agora.");
      setView(payload as ClassicsView); setErro(null);
    } catch (error) { setErro((error as Error).message); }
  }, []);

  useEffect(() => {
    let alive = true, timer = 0;
    const ask = async () => { if (document.visibilityState === "visible") await carregar(); if (alive) timer = window.setTimeout(ask, POLL_MS); };
    void ask();
    const back = () => { if (document.visibilityState === "visible") { window.clearTimeout(timer); void ask(); } };
    document.addEventListener("visibilitychange", back);
    return () => { alive = false; window.clearTimeout(timer); document.removeEventListener("visibilitychange", back); };
  }, [carregar]);

  // a matéria do dia: pedida uma vez, quando a edição já tem as faixas
  useEffect(() => {
    if (!view || pediuMateria.current || view.today.story || view.today.storyStatus || !view.today.edition) return;
    pediuMateria.current = true;
    void carregar({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "STORY" }) });
  }, [view, carregar]);

  const escolher = useCallback((genre: ClassicGenre) => {
    setView((v) => (v ? { ...v, today: { ...v.today, nextGenre: genre } } : v));
    void carregar({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "GENRE", genre }) });
  }, [carregar]);

  if (!view) return <div className={styles.vazio} role="status">{erro ?? "Imprimindo o jornal de hoje…"}</div>;
  return <Folha view={view} onGenre={escolher} />;
}

type Tempo = { t: string; s: string; nuvem: boolean };
function tempoDe(view: ClassicsView): Tempo {
  const { progress, playing } = view.today, q = progress.breaks.length;
  if (progress.tacada) return { t: "Céu de brigadeiro", s: "Nenhuma pausa do começo ao fim.", nuvem: false };
  if (q) return { t: "Nublado com escalas", s: `${q} ${q > 1 ? "pausas" : "pausa"} hoje. Ainda fecha.`, nuvem: true };
  if (playing) return { t: "Tempo firme", s: "Faixa atrás de faixa.", nuvem: false };
  return { t: "Previsão: céu limpo", s: "Nenhuma pausa à vista.", nuvem: false };
}

const estadoTexto = (s: AlbumState, total?: number) => (s === "tacada" ? "de uma tacada" : s === "inteiro" ? "inteiro" : s ? `${s.heard} de ${s.total}` : total ? "ainda não" : "");
const frac = (s: AlbumState) => (s === "tacada" || s === "inteiro" ? 1 : s ? s.heard / Math.max(1, s.total) : 0);

function Folha({ view, onGenre }: { view: ClassicsView; onGenre: (genre: ClassicGenre) => void }) {
  const { today } = view;
  const tracks = useMemo(() => today.edition?.tracks ?? [], [today.edition]);
  const total = useMemo(() => tracks.reduce((s, t) => s + t.durationSec, 0), [tracks]);
  const heardSet = useMemo(() => new Set(today.progress.heard), [today.progress.heard]);
  const playingIndex = today.playing?.index ?? -1;

  const folhaRef = useRef<HTMLElement>(null), sobRef = useRef<SVGSVGElement>(null), sobreRef = useRef<SVGSVGElement>(null);
  const caneta = useRef<Caneta | null>(null);
  const [tint, setTint] = useState<string | null>(null);
  const [largura, setLargura] = useState(0);
  const papel = folhaDe(tint);

  // ── a caneta nasce com a folha ──
  useLayoutEffect(() => {
    if (!folhaRef.current || !sobRef.current || !sobreRef.current) return;
    const c = new Caneta(folhaRef.current, { sob: sobRef.current, sobre: sobreRef.current }, reduzido, familia());
    caneta.current = c; c.mede();
    return () => { c.destroi(); caneta.current = null; };
  }, []);

  // ── a folha muda de largura: refaz as medidas ──
  useEffect(() => {
    const folha = folhaRef.current; if (!folha) return;
    // a altura também conta: a capa, a matéria e o nome do jornal chegam depois e empurram a manchete
    let antes = "", t = 0;
    const ro = new ResizeObserver(() => {
      caneta.current?.mede();
      const w = folha.offsetWidth, chave = `${w}x${folha.offsetHeight}`; if (chave === antes) return; antes = chave;
      window.clearTimeout(t); t = window.setTimeout(() => { setLargura(w); caneta.current?.refaz(); }, 160);
    });
    void document.fonts?.ready.then(() => caneta.current?.refaz());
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
  if (tocando.current.index !== playingIndex) tocando.current = { index: playingIndex, desde: Date.now() };
  const agora = useRef({ tracks, heardSec: today.progress.heardSec, heardSet });
  agora.current = { tracks, heardSec: today.progress.heardSec, heardSet };
  const posDe = () => { const { index, desde } = tocando.current, t = agora.current.tracks[index]; if (index < 0 || !t) return 0; return Math.min(0.97, (Date.now() - desde) / 1000 / t.durationSec); };
  const feitoSeg = () => { const { index } = tocando.current, a = agora.current; return a.heardSec + (index >= 0 && !a.heardSet.has(index) ? posDe() * (a.tracks[index]?.durationSec ?? 0) : 0); };

  // ── a manchete: só as palavras que mudam se mexem; a caneta grifa depois ──
  const mancheteRef = useRef<HTMLHeadingElement>(null), dia7Ref = useRef<HTMLDivElement>(null), leadRef = useRef<HTMLElement>(null);
  const palAntes = useRef<string[]>([]);
  const h = today.headline.h, extra = today.headline.extra;
  useLayoutEffect(() => {
    const m = mancheteRef.current, c = caneta.current; if (!m || !c) return;
    const ps = [...m.querySelectorAll<HTMLElement>("[data-p]")], novas = ps.filter((s, j) => s.textContent !== palAntes.current[j]);
    palAntes.current = ps.map((s) => s.textContent ?? "");
    if (!reduzido()) novas.forEach((s, j) => s.animate([{ opacity: 0, transform: "translateY(.4em) rotate(3deg)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: j * 55, easing: "cubic-bezier(.22,1,.36,1)", fill: "backwards" }));
    ["grifo", "roda", "extra", "cal"].forEach((k) => c.tira(k));
    const timer = window.setTimeout(() => {
      c.mede();
      c.marca("grifo", { camada: "sob", opac: 0.92, dur: 520, els: () => [...m.querySelectorAll("mark")], forma: (rr) => rr.flat().map((r, i) => ({ d: traco(r.x - 6, r.x + r.w + 6, r.y + r.h * 0.62, i), larg: Math.min(40, r.h * 0.46) })) });
      if (!extra) return;
      c.marca("roda", { camada: "sobre", dur: 950, larg: 5, els: () => [...m.querySelectorAll("[data-p]")], forma: (rr) => { const u = uniao(rr.flat()), e = (folhaRef.current?.offsetWidth ?? 0) < 640; return [{ d: roda(u.x + u.w / 2, u.y + u.h / 2, u.w / 2 + (e ? 12 : 28), u.h / 2 + (e ? 12 : 22), 1.3) }]; } });
      c.marca("extra", { camada: "sobre", dur: 520, els: () => [...m.querySelectorAll("[data-p]")], forma: (rr) => {
        const u = uniao(rr.flat()), W = folhaRef.current?.offsetWidth ?? 0, e = W < 640, w = e ? 118 : 150, hh = e ? 40 : 50, lado = W - (u.x + u.w) >= w + 40;
        const cx = lado ? Math.min(W - w / 2 - 16, u.x + u.w + 30) : W - w / 2 - 14, cy = lado ? Math.max(70, u.y - 4) : u.y - hh / 2 - 22, tam = e ? 27 : 34, a = (-8 * Math.PI) / 180;
        const pts: Array<[number, number]> = []; for (let k = 0; k <= 14; k++) pts.push([-w / 2 + (w * k) / 14, k % 2 ? -hh / 2 : hh / 2]);
        const d = pts.map(([px, py], k) => `${k ? "L" : "M"}${(cx + px * Math.cos(a) - py * Math.sin(a)).toFixed(1)} ${(cy + px * Math.sin(a) + py * Math.cos(a)).toFixed(1)}`).join("");
        return [{ d, larg: e ? 14 : 17 }, { texto: "EXTRA!", x: cx, y: cy + tam * 0.35, rot: -8, tam }];
      } });
      c.marca("cal", { camada: "sobre", dur: 700, larg: 3.5, els: () => [dia7Ref.current], forma: (rr) => { const u = uniao(rr.flat()); return [{ d: roda(u.x + u.w / 2, u.y + u.h / 2, u.w / 2 + 7, u.h / 2 + 7, 2.1) }]; } });
    }, reduzido() ? 0 : 440 + Math.min(8, novas.length) * 55);
    return () => window.clearTimeout(timer);
  }, [h, extra]);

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
      d.style.cssText = `left:${cx}px;top:${cy}px;width:${s}px;height:${s}px;background:${k % 4 ? "#161513" : "#8a8276"}`;
      folha.appendChild(d);
      const a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 280;
      d.animate([{ transform: "translate(-50%,-50%) scale(.4)", opacity: 1 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * v).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * v * 0.7 - 70).toFixed(0)}px)) scale(1)`, opacity: 1, offset: 0.5 }, { transform: `translate(calc(-50% + ${(Math.cos(a) * v * 1.25).toFixed(0)}px), calc(-50% + ${(Math.sin(a) * v * 0.7 + 160).toFixed(0)}px)) scale(.3)`, opacity: 0 }],
        { duration: 1300 + Math.random() * 600, delay: Math.random() * 140, easing: "cubic-bezier(.2,.7,.4,1)", fill: "backwards" }).onfinish = () => d.remove();
    }
  }, [today.progress.tacada]);

  // ── o boletim: foco forçado quando a matéria cita uma faixa ──
  const [forcado, setForcado] = useState<number | null>(null);
  const foco = forcado ?? (playingIndex >= 0 ? playingIndex : today.progress.complete ? tracks.length - 1 : Math.max(0, tracks.findIndex((_, i) => i > today.progress.last && !heardSet.has(i)) >= 0 ? tracks.findIndex((_, i) => i > today.progress.last && !heardSet.has(i)) : tracks.findIndex((_, i) => !heardSet.has(i))));
  const notas = useMemo(() => new Map((today.story?.notas ?? []).map((n) => [n.faixa - 1, n.nota])), [today.story]);
  const tres = useMemo(() => new Set((today.story?.tres ?? []).map((t) => t.faixa - 1)), [today.story]);
  const lisRef = useRef<Array<HTMLLIElement | null>>([]);
  const [bolha, setBolha] = useState<{ i: number; left: number; top: number } | null>(null);
  const bolhaT = useRef(0);
  const cita = useCallback((i: number, botao: HTMLElement) => {
    const c = caneta.current; if (!c) return;
    window.clearTimeout(bolhaT.current); setBolha(null); c.tira("cita"); setForcado(i);
    window.setTimeout(() => {
      const alvo = lisRef.current[i]?.querySelector("b"), pr = document.getElementById("classicos-prompter")?.getBoundingClientRect();
      const ar = alvo?.getBoundingClientRect(), br = botao.getBoundingClientRect();
      const perto = Boolean(ar && pr && ar.top >= pr.top && ar.bottom <= pr.bottom && Math.abs(ar.top - br.top) < 640 && ar.left > br.right);
      c.marca("cita", { camada: "sobre", dur: 420, larg: 3.2, els: () => (perto ? [botao, alvo] : [botao]), forma: (rr) => {
        const m = uniao(rr[0]), out: Array<{ d: string; larg?: number }> = [{ d: roda(m.x + m.w / 2, m.y + m.h / 2, m.w / 2 + 8, m.h / 2 + 6, i) }];
        if (perto && rr[1]?.length) { const t = uniao(rr[1]), a = { x: m.x + m.w + 8, y: m.y + m.h / 2 }, z = { x: t.x - 10, y: t.y + t.h / 2 }; out.push({ d: curva(a, z, i), larg: 2.6 }, { d: `M${z.x - 9} ${z.y - 7} L${z.x} ${z.y} L${z.x - 10} ${z.y + 5}`, larg: 2.6 }, { d: roda(t.x + t.w / 2, t.y + t.h / 2, t.w / 2 + 9, t.h / 2 + 7, i + 3) }); }
        return out;
      } });
      if (!perto && folhaRef.current) { const fol = folhaRef.current.getBoundingClientRect(); setBolha({ i, left: Math.max(8, Math.min(fol.width - 270, br.left - fol.left)), top: br.bottom - fol.top + 10 }); }
      bolhaT.current = window.setTimeout(() => { c.tira("cita"); setBolha(null); setForcado(null); }, 5200);
    }, reduzido() ? 0 : 650);
  }, []);
  useEffect(() => () => window.clearTimeout(bolhaT.current), []);

  // ── a linha do disco ──
  const compacto = largura > 0 && largura < 640;
  const geo = compacto ? { X0: 22, X1: 578, Y: 62, W: 600, H: 110 } : { X0: 30, X1: 860, Y: 112, W: 1000, H: 160 };
  const inicio = useMemo(() => { let acc = 0; return tracks.map((t) => { const s = acc; acc += t.durationSec; return s; }); }, [tracks]);
  const rx = (t: number) => geo.X0 + ((geo.X1 - geo.X0) * t) / Math.max(1, total);
  const escalas = today.progress.breaks.map((b) => b.at);
  const escFeitas = useRef<Set<number> | null>(null);
  const escNovas = useMemo(() => { const antes = escFeitas.current; const novas = new Set(antes ? escalas.filter((i) => !antes.has(i)) : []); escFeitas.current = new Set(escalas); return novas; }, [escalas.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── o relógio de cada quadro: plaquinhas de minuto, teleprompter, agulha, letreiro e foto ──
  const relogioRef = useRef<HTMLSpanElement>(null), olRef = useRef<HTMLOListElement>(null), trilhoRef = useRef<HTMLDivElement>(null);
  const agulhaRef = useRef<SVGGElement>(null), agTRef = useRef<SVGTextElement>(null), segVivoRef = useRef<SVGLineElement>(null), vivoTxtRef = useRef<HTMLSpanElement>(null);
  const fotoCv = useRef<HTMLCanvasElement>(null);
  const [minutos, setMinutos] = useState(Math.floor(today.progress.heardSec / 60));
  const quadroDados = useRef({ foco, playingIndex, tracks, inicio, total, completo: today.progress.complete, papel, rx, geo, compacto });
  quadroDados.current = { foco, playingIndex, tracks, inicio, total, completo: today.progress.complete, papel, rx, geo, compacto };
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
      if (ol && li && pr) {
        const ph = pr.clientHeight, alvo = Math.max(-34, Math.min(ol.offsetHeight - ph + 34, li.offsetTop + li.offsetHeight / 2 - ph / 2));
        promY += (alvo - promY) * (reduz ? 1 : Math.min(1, dt * 0.009)); ol.style.transform = `translateY(${(-promY).toFixed(1)}px)`;
      }
      const pos = posDe();
      if (d.playingIndex >= 0) lisRef.current[d.playingIndex]?.style.setProperty("--p", pos.toFixed(3));
      // agulha e trecho no ar
      const ag = agulhaRef.current, seg = segVivoRef.current;
      if (ag && seg) {
        if (d.playingIndex >= 0 && d.tracks[d.playingIndex]) {
          const t = d.tracks[d.playingIndex], a = d.rx(d.inicio[d.playingIndex]), x = d.rx(d.inicio[d.playingIndex] + t.durationSec * pos);
          ag.setAttribute("opacity", "1"); ag.setAttribute("transform", `translate(${x.toFixed(1)} ${d.geo.Y})`);
          if (agTRef.current) agTRef.current.textContent = d.compacto ? t.name.slice(0, 22) : mmss(t.durationSec * pos);
          seg.setAttribute("x1", a.toFixed(1)); seg.setAttribute("x2", x.toFixed(1)); seg.setAttribute("opacity", "1");
        } else { ag.setAttribute("opacity", "0"); seg.setAttribute("opacity", "0"); }
      }
      if (vivoTxtRef.current && d.playingIndex >= 0 && d.tracks[d.playingIndex]) { const t = d.tracks[d.playingIndex]; vivoTxtRef.current.textContent = `No ar: ${dois(d.playingIndex + 1)} ${t.name} · ${mmss(t.durationSec * pos)} de ${mmss(t.durationSec)}`; }
      // letreiro
      const tr = trilhoRef.current;
      if (tr && !reduz) { const larg = (tr.firstElementChild as HTMLElement | null)?.offsetWidth || 1; off -= dt * 0.055; if (off <= -larg) off += larg; tr.style.transform = `translateX(${off.toFixed(1)}px)`; }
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

  const tempo = tempoDe(view);
  const vivo = playingIndex >= 0;
  const linhasTicker = [
    vivo ? "" : today.progress.complete ? `${today.album.title} terminou. Fim da transmissão` : "Nada tocando agora. A próxima notícia sai do teu play",
    `Placar do dia: ${today.progress.heard.length} de ${tracks.length || "?"} faixas`, `Sequência: ${view.season.streak} ${view.season.streak === 1 ? "dia" : "dias"} seguidos`,
    ...(view.collections[0] ? [`${view.collections[0].name}: ${view.collections[0].complete} de ${view.collections[0].albums.length}`] : []),
    `Amanhã nas bancas: ${view.tomorrow.title}`,
  ];
  const partes = h.split("*");
  const style = { "--folha": papel } as CSSProperties;

  return (
    <div className={styles.wrap}>
      <main ref={folhaRef} className={styles.folha} style={style} aria-label={`O Clássico, edição de ${today.date}`}>
        <svg ref={sobRef} className={`${styles.tinta} ${styles.sob}`} aria-hidden="true" />
        <div className={styles.miolo}>
          <header className={styles.cabeca}>
            <div className={`${styles.orelha} ${styles.orelhaEsq} ${styles.imprime}`}><span className={styles.caps}>Ano I</span><span className={styles.caps}>edição nº</span><Flap value={String(today.editionNo)} size={Math.max(2, String(today.editionNo).length)} delay={8} /></div>
            <Masthead />
            <div className={`${styles.orelha} ${styles.orelhaDir} ${styles.imprime}`} style={{ animationDelay: "140ms" }}>
              <svg viewBox="0 0 54 54" aria-hidden="true"><g className={styles.sol}><circle cx="27" cy="27" r="10" fill="none" stroke="#161513" strokeWidth="3" /><path d="M27 4v7M27 43v7M4 27h7M43 27h7M10.7 10.7l5 5M38.3 38.3l5 5M10.7 43.3l5-5M38.3 15.7l5-5" stroke="#161513" strokeWidth="3" strokeLinecap="round" /></g><g className={styles.nuvem} opacity={tempo.nuvem ? 1 : 0}><path d="M13 41h27a9 9 0 0 0 0-18 12 12 0 0 0-23-3 10 10 0 0 0-4 21z" style={{ fill: "var(--folha)" }} stroke="#161513" strokeWidth="3" strokeLinejoin="round" /></g></svg>
              <b>{tempo.t}</b><span>{tempo.s}</span>
            </div>
          </header>
          <div className={`${styles.datas} ${styles.caps} ${styles.imprime}`} style={{ animationDelay: "160ms" }}>
            <span><span className={styles.soCel}>Edição nº {today.editionNo} · </span>{today.date}</span><span>O jornal da tua jornada</span><span>Tiragem: um exemplar, o teu</span><span>Preço: {Math.max(1, Math.round(total / 60))} minutos</span>
          </div>
          <div className={`${styles.ticker} ${styles.imprime}`} style={{ animationDelay: "200ms" }} aria-hidden="true">
            <span className={`${styles.vivo} ${styles.caps}`} data-ao={vivo || undefined}>{vivo ? "ao vivo" : `atualizado às ${new Date(view.updatedAt).toTimeString().slice(0, 5)}`}</span>
            <div className={styles.corre}><div ref={trilhoRef} className={styles.trilho}>{[0, 1].map((g) => <div key={g}>{linhasTicker.map((l, i) => <span key={i} ref={i === 0 && g === 0 ? vivoTxtRef : undefined}>{l}</span>)}</div>)}</div></div>
          </div>

          <div className={styles.grade}>
            <article ref={leadRef} className={`${styles.lead} ${styles.imprime}`} style={{ animationDelay: "260ms" }}>
              <span className={styles.chapeu}>{today.headline.chapeu}</span>
              <h2 ref={mancheteRef} className={`${styles.manchete} ${extra ? styles.grande : ""}`} aria-live="polite">
                {partes.map((parte, j) => { const pal = parte.split(/(\s+)/).filter(Boolean).map((w, k) => (/^\s+$/.test(w) ? w : <span key={k} data-p className={styles.p}>{w}</span>)); return j % 2 ? <mark key={j}>{pal}</mark> : <span key={j}>{pal}</span>; })}
              </h2>
              <p className={styles.fina}>{today.headline.fina}</p>
              <div className={styles.corpo}>
                <div>
                  <figure className={styles.foto}>
                    <canvas ref={fotoCv} role="img" aria-label={`Capa de ${today.album.title}, impressa ${Math.round((today.progress.heardSec / Math.max(1, total)) * 100)}%${vivo ? ", com o disco girando" : ""}`} />
                    <figcaption>{today.album.title}, {today.album.artist}, {today.album.year}. A capa imprime enquanto tu ouve, ganha vida quando toca e sai nítida quando o disco fecha.{today.edition?.sourceUrl && <> <a href={today.edition.sourceUrl} target="_blank" rel="noreferrer">Abrir no Apple Music</a></>}</figcaption>
                  </figure>
                  {today.story && today.story.tres.length > 0 && (
                    <aside className={styles.naoperde} aria-label="As três que tu não pode perder"><h3>As três que tu não pode perder</h3><ol>
                      {today.story.tres.map((t) => <li key={t.faixa}><span className={styles.nn}>{dois(t.faixa)}</span><p><button type="button" className={styles.cita} onClick={(e) => cita(t.faixa - 1, e.currentTarget)}>{tracks[t.faixa - 1]?.name}</button>, {t.por.replace(/\.$/, "")}.</p></li>)}
                    </ol></aside>
                  )}
                </div>
                <div className={styles.materia}>
                  {today.story ? <>
                    <p className={styles.assina}>Do amigo, com apuração do Gemini</p>
                    <p className={styles.abre}><Citado texto={today.story.abre} tracks={tracks} onCita={cita} /></p>
                    {today.story.secoes.map((s) => <div key={s.titulo}><h3>{s.titulo}</h3><p><Citado texto={s.texto} tracks={tracks} onCita={cita} /></p></div>)}
                  </> : <>
                    <p className={styles.assina}>{today.storyStatus === "PREPARING" || (!today.storyStatus && today.edition) ? "o amigo está apurando a matéria…" : "Do amigo"}</p>
                    <p className={styles.abre}>{today.album.why}</p>
                    <h3>O desafio</h3>
                    <p>{tracks.length ? `${tracks.length} faixas, ${Math.max(1, Math.round(total / 60))} minutos, na ordem da edição do catálogo. Ouvindo do começo ao fim sem parar, a caneta circula a manchete.` : "A ordem das faixas chega em instantes."}</p>
                  </>}
                </div>
              </div>
              <section className={styles.linha} aria-label="A linha do disco">
                <h3 className={styles.rotulo}>A linha de hoje <span ref={relogioRef}>{mmss(today.progress.heardSec)} de {mmss(total)}</span></h3>
                <svg className={styles.ramal} viewBox={`0 0 ${geo.W} ${geo.H}`} role="img" aria-label={`As ${tracks.length} faixas como paradas, espaçadas pelo tempo de cada uma`}>
                  <line x1={geo.X0} y1={geo.Y} x2={geo.X1} y2={geo.Y} stroke="rgba(22,21,19,.17)" strokeWidth={compacto ? 10 : 9} strokeLinecap="round" />
                  {tracks.map((t, i) => heardSet.has(i) && <line key={i} x1={rx(inicio[i])} y1={geo.Y} x2={rx(inicio[i] + t.durationSec)} y2={geo.Y} stroke="#161513" strokeWidth={compacto ? 10 : 9} />)}
                  <line ref={segVivoRef} y1={geo.Y} y2={geo.Y} stroke="#161513" strokeWidth={compacto ? 10 : 9} opacity={0} />
                  {tracks.map((t, i) => { const x = rx(inicio[i] + t.durationSec), cl = tres.has(i); return <g key={i}>
                    <circle cx={x} cy={geo.Y} r={cl ? 9 : 6.5} fill={heardSet.has(i) ? "#161513" : papel} stroke="#161513" strokeWidth={cl ? 4 : 3} />
                    {compacto ? <text x={x} y={geo.Y + 30} fontSize="15" textAnchor="middle" fill="#161513" className={styles.rt}>{dois(i + 1)}</text>
                      : <><text x={x - 4} y={geo.Y - 20} fontSize="15" fill="#161513" transform={`rotate(-34 ${x - 4} ${geo.Y - 20})`} className={styles.rt}>{t.name.length > 30 ? `${t.name.slice(0, 28)}…` : t.name}</text><text x={x} y={geo.Y + 30} fontSize="12" textAnchor="middle" fill="#625c54">{mmss(t.durationSec)}</text></>}
                  </g>; })}
                  <text x={geo.X0} y={geo.Y + 30} fontSize="12" textAnchor="middle" fill="#625c54">0:00</text>
                  {escalas.map((i) => { const x = rx(inicio[i] ?? 0); return <g key={i} className={escNovas.has(i) ? styles.novo : undefined}><path d={`M${x - 2} ${geo.Y - 22} L${x + 2} ${geo.Y - 7} L${x - 1} ${geo.Y + 8} L${x + 2} ${geo.Y + 22}`} stroke="#f3d31b" strokeWidth="6" strokeLinecap="round" fill="none" /><text x={x} y={compacto ? geo.Y - 30 : geo.Y + 48} fontSize="13" textAnchor="middle" fill="#161513" className={styles.rt}>escala</text></g>; })}
                  <g ref={agulhaRef} opacity={0}><path d="M0 -12 L7 -24 L-7 -24 Z" fill="#161513" /><text ref={agTRef} y={-30} fontSize="13" textAnchor="middle" fill="#161513" className={styles.rt} /></g>
                </svg>
              </section>
            </article>

            <aside className={`${styles.lateral} ${styles.imprime}`} style={{ animationDelay: "340ms" }}>
              <section><h2>Boletim das faixas</h2>
                <div className={styles.prompter} id="classicos-prompter"><ol ref={olRef} aria-label={`Faixas de ${today.album.title}`}>
                  {tracks.map((t, i) => { const ao = i === playingIndex, ok = heardSet.has(i); return (
                    <li key={i} ref={(el) => { lisRef.current[i] = el; }} className={styles.fx} data-foco={i === foco || undefined} data-ao={ao || undefined} data-ok={ok || undefined}>
                      <span className={styles.fxN}>{dois(i + 1)}</span>
                      <span className={styles.fxT}><b>{t.name}</b>{tres.has(i) && <span className={styles.cl}>não perde</span>}{notas.get(i) && <small>{notas.get(i)}</small>}</span>
                      <span className={styles.fxD}>{mmss(t.durationSec)}<span className={styles.fxS}>{ao ? "no ar" : ok ? "✓ ouvida" : "—"}</span></span>
                    </li>); })}
                </ol></div>
              </section>
              <section><h2>Placar do dia</h2>
                <div className={styles.placar}>
                  <div><Flap value={`${today.progress.heard.length}/${tracks.length}`} size={String(tracks.length).length * 2 + 1} label={`${today.progress.heard.length} de ${tracks.length} faixas`} /><small>faixas</small></div>
                  <div><Flap value={`${minutos}'`} size={3} label={`${minutos} minutos`} /><small>minutos</small></div>
                  <div><Flap value={String(today.progress.breaks.length)} size={2} label={`${today.progress.breaks.length} escalas`} /><small>escalas</small></div>
                </div>
                <div className={styles.temporada}>
                  <div><Risquinhos dias={view.season.streak} hoje={today.progress.heard.length > 0} /><b>{view.season.streak}</b><span>{view.season.streak === 1 ? "dia seguido" : "dias seguidos"}</span></div>
                  <div><b>{view.season.complete}</b><span>discos inteiros</span></div>
                  <div><b>{view.season.tacadas}</b><span>de uma tacada</span></div>
                </div>
              </section>
              <section><h2>{MESES[view.month.month - 1]} em capas</h2><Calendario view={view} papel={papel} hojeRef={dia7Ref} q={feitoSeg() / Math.max(1, total)} /></section>
              <button type="button" className={styles.fb} onClick={virar}>virar cartão</button>
            </aside>
          </div>

          <Tabela view={view} />
          <Pilha view={view} hojeQ={today.progress.heardSec / Math.max(1, total)} />

          <div className={styles.bancas}>
            <p>Amanhã nas bancas: {view.tomorrow.title}, {view.tomorrow.artist}</p>
            <div className={styles.grupo} role="group" aria-label="Caderno de amanhã">
              <span className={styles.caps} style={{ color: "var(--cinza)" }}>caderno de amanhã</span>
              {CLASSIC_GENRES.map((g) => <button key={g} type="button" className={styles.fb} aria-pressed={view.today.nextGenre === g} onClick={() => onGenre(g)}>{GENRE_LABEL[g]}</button>)}
            </div>
          </div>
        </div>
        <svg ref={sobreRef} className={`${styles.tinta} ${styles.sobre}`} aria-hidden="true" />
        {bolha && tracks[bolha.i] && <div className={styles.bolha} style={{ left: bolha.left, top: bolha.top }} role="status"><b>faixa {dois(bolha.i + 1)} · {mmss(tracks[bolha.i].durationSec)} · {heardSet.has(bolha.i) ? "ouvida" : playingIndex === bolha.i ? "no ar" : "ainda não"}</b>{notas.get(bolha.i) ?? tracks[bolha.i].name}</div>}
      </main>
      <dialog ref={dlgRef} className={styles.dlg} aria-labelledby="classicos-dlg">
        <canvas ref={cartaoRef} width={1080} height={1350} role="img" aria-label="A primeira página de hoje como cartão" />
        <div className={styles.pe}><span id="classicos-dlg">A primeira página de hoje, pra mandar pra alguém.</span><span style={{ display: "flex", gap: 8 }}><button type="button" onClick={() => void compartilhar()}>mandar</button><button type="button" onClick={() => dlgRef.current?.close()}>fechar</button></span></div>
      </dialog>
    </div>
  );
}

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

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

/** Texto da matéria com as faixas citadas viradas botão: a caneta liga a citação ao boletim. */
function Citado({ texto, tracks, onCita }: { texto: string; tracks: Array<{ name: string }>; onCita: (i: number, el: HTMLElement) => void }) {
  const nomes = tracks.map((t, i) => ({ n: t.name, i })).filter((t) => t.n.length >= 4).sort((a, b) => b.n.length - a.n.length);
  const out: ReactNode[] = []; let resto = texto, k = 0;
  while (resto) {
    let melhor: { at: number; n: string; i: number } | null = null;
    for (const t of nomes) { const at = resto.indexOf(t.n); if (at >= 0 && (!melhor || at < melhor.at)) melhor = { at, n: t.n, i: t.i }; }
    if (!melhor) { out.push(resto); break; }
    const alvo = melhor;
    out.push(resto.slice(0, alvo.at));
    out.push(<button key={k++} type="button" className={styles.cita} aria-label={`${alvo.n}, faixa ${alvo.i + 1}`} onClick={(e) => onCita(alvo.i, e.currentTarget)}>{alvo.n}</button>);
    resto = resto.slice(alvo.at + alvo.n.length);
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
    return <path key={k} d={d} fill="none" stroke={ehHoje ? "#f3d31b" : "#161513"} strokeWidth={ehHoje ? 5 : 2.6} strokeLinecap="round" className={ehHoje && novo ? styles.novo : undefined} />;
  })}</svg>;
}

function Calendario({ view, papel, hojeRef, q }: { view: ClassicsView; papel: string; hojeRef: React.RefObject<HTMLDivElement | null>; q: number }) {
  const { year, month, today, days } = view.month;
  const primeiro = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(), total = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const porDia = new Map(days.map((d) => [d.day, d]));
  return <div className={styles.cal}>
    {["D", "S", "T", "Q", "Q", "S", "S"].map((d, i) => <span key={i} className={styles.sem}>{d}</span>)}
    {Array.from({ length: primeiro }, (_, i) => <span key={`b${i}`} />)}
    {Array.from({ length: total }, (_, i) => {
      const d = i + 1, item = porDia.get(d), ehHoje = d === today;
      if (!item) return <div key={d} className={styles.dia} data-futuro={d > today || undefined}><span className={styles.dn}>{d}</span></div>;
      const capa = coverProxyUrl(item.artworkUrl), cheio = item.state === "tacada" || item.state === "inteiro";
      return <div key={d} ref={ehHoje ? hojeRef : undefined} className={styles.dia} data-c data-meio={!cheio && !ehHoje ? true : undefined} data-hoje={ehHoje || undefined}
        style={{ backgroundImage: capa ? `url("${capa}")` : undefined, backgroundColor: capa ? undefined : "#2a2824", "--q": `${Math.round(q * 100)}%`, "--folha": papel } as CSSProperties}
        title={`${d}: ${item.title}${item.state ? ` (${estadoTexto(item.state)})` : ""}`}>
        <span className={styles.dn}>{d}</span><b>{item.title}</b>
        {item.state && typeof item.state === "object" && <i className={styles.q}>{item.state.heard}/{item.state.total}</i>}
        {item.state === "tacada" && !ehHoje && <svg viewBox="0 0 40 40" preserveAspectRatio="none" aria-hidden="true"><path d={roda(20, 20, 18.5, 18.5, d)} fill="none" stroke="#f3d31b" strokeWidth="3.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>}
      </div>;
    })}
  </div>;
}

/** A tabela das coleções, com a estante de lombadas; quem sobe de posição desliza pro lugar novo. */
function Tabela({ view }: { view: ClassicsView }) {
  const tbody = useRef<HTMLTableSectionElement>(null);
  const antes = useRef<Map<string, number> | null>(null), ordem = useRef<Map<string, number> | null>(null);
  const posAntes = ordem.current;
  useLayoutEffect(() => {
    const tb = tbody.current; if (!tb) return;
    const agora = new Map([...tb.children].map((tr) => [(tr as HTMLElement).dataset.n ?? "", tr.getBoundingClientRect().top]));
    if (antes.current && !reduzido()) for (const tr of tb.children) { const n = (tr as HTMLElement).dataset.n ?? "", a = antes.current.get(n), b = agora.get(n); if (a != null && b != null && Math.abs(a - b) > 1) tr.animate([{ transform: `translateY(${a - b}px)` }, { transform: "none" }], { duration: 650, easing: "cubic-bezier(.22,1,.36,1)" }); }
    antes.current = agora; ordem.current = new Map(view.collections.map((c, i) => [c.key, i]));
  }, [view.collections]);
  const tique = <svg viewBox="0 0 18 11" aria-hidden="true"><path d="M2 6 L7 10 L16 2" fill="none" stroke="#f3d31b" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" /></svg>;
  return <section className={styles.secao}>
    <h2>Tabela das coleções</h2>
    <p className={styles.nota}>Classificação pelo quanto cada coleção já foi ouvida na jornada. Na estante, a lombada enche com o disco; o visto da caneta é de uma tacada.</p>
    <div className={styles.rolaTabela}><table className={styles.tabela}><thead><tr><th>pos</th><th>coleção</th><th className={`${styles.num} ${styles.opc}`}>discos</th><th className={`${styles.num} ${styles.opc}`}>inteiros</th><th className={styles.num}>%</th><th>estante</th></tr></thead>
      <tbody ref={tbody}>{view.collections.map((c, i) => { const sobe = posAntes ? (posAntes.get(c.key) ?? i) - i : 0; return (
        <tr key={c.key} data-n={c.key} className={sobe > 0 ? styles.mexeu : undefined}>
          <td className={styles.pos}>{i + 1}º</td><td className={styles.nome}>{c.name}{sobe > 0 && <span className={styles.sobe}>▲ {sobe}</span>}</td>
          <td className={`${styles.num} ${styles.opc}`}>{c.albums.length}</td><td className={`${styles.num} ${styles.opc}`}>{c.complete}</td><td className={styles.num}>{c.pct}</td>
          <td><span className={styles.estante}>{c.albums.map((a) => <Lombada key={a.key} titulo={a.title} capa={a.artworkUrl} state={a.state} tique={a.state === "tacada" ? tique : null} />)}</span></td>
        </tr>); })}</tbody></table></div>
  </section>;
}

/** Uma lombada: enche na cor da capa conforme o disco foi ouvido. */
function Lombada({ titulo, capa, state, tique }: { titulo: string; capa: string | null; state: AlbumState; tique: ReactNode }) {
  const [cor, setCor] = useState<string | null>(null);
  useEffect(() => { let alive = true; void carrega(coverProxyUrl(capa)).then((img) => { if (alive && img) setCor(tintaDe(readTint(img))); }); return () => { alive = false; }; }, [capa]);
  const q = frac(state);
  return <span className={styles.lomb} data-nada={q ? undefined : true} style={{ "--c": cor ?? "#3a3732", "--q": `${Math.round(q * 100)}%` } as CSSProperties} title={`${titulo}${state ? `: ${estadoTexto(state)}` : ""}`}>{tique}</span>;
}

/** As edições anteriores: cada dia na cor do disco, com a foto impressa até onde tu ouviu. */
function Pilha({ view, hojeQ }: { view: ClassicsView; hojeQ: number }) {
  const { today } = view;
  const itens = [...view.past.map((p) => ({ ...p, hoje: false })), { dayKey: today.dayKey, day: Number(today.dayKey.slice(8)), editionNo: today.editionNo, albumKey: today.album.key, title: today.album.title, artworkUrl: today.edition?.artworkUrl ?? null, headline: today.headline.h.replace(/\*/g, ""), state: null as AlbumState, progress: hojeQ, hoje: true }];
  return <section className={styles.secao}>
    <h2>Edições anteriores</h2>
    <p className={styles.nota}>Cada dia sai na cor do disco. A foto imprime até onde tu ouviu.</p>
    <div className={styles.pilha}>{itens.map((e, i) => <Edicao key={e.dayKey} item={e} r={((i * 5) % 7) - 3} />)}</div>
  </section>;
}

function Edicao({ item, r }: { item: { dayKey: string; day: number; editionNo: number; title: string; artworkUrl: string | null; headline: string; state: AlbumState; progress: number; hoje: boolean }; r: number }) {
  const cv = useRef<HTMLCanvasElement>(null);
  const [papel, setPapel] = useState("#ebe6da");
  useEffect(() => {
    let alive = true;
    void carrega(coverProxyUrl(item.artworkUrl)).then((img) => {
      if (!alive || !cv.current) return;
      const fam = familia(), tint = img ? readTint(img) : null, fundo = folhaDe(tint);
      setPapel(fundo);
      const s = cenaParada((img as Fonte | null) ?? capaTipografica(item.title, "", 0, fam), tint, item.title, fam), q = item.progress;
      imprime(cv.current, s, 0.5 + 0.5 * q, q >= 1 ? 1 : 0, fundo, s);
    });
    return () => { alive = false; };
  }, [item.artworkUrl, item.title, item.progress]);
  return <article className={`${styles.edicao} ${item.hoje ? styles.edicaoHoje : ""}`} style={{ "--r": `${r}deg`, "--fm": papel } as CSSProperties}>
    <div className={styles.mh}>O Clássico</div>
    <div className={styles.dt}>{item.hoje ? "hoje" : `${dois(item.day)}/${item.dayKey.slice(5, 7)}`} · nº {item.editionNo}</div>
    <div className={styles.hd}>{item.headline}</div>
    <canvas ref={cv} role="img" aria-label={`Foto de ${item.title}`} />
    <div className={styles.ln} /><div className={styles.ln} /><div className={styles.ln} />
    {item.state === "tacada" && <span className={styles.ex}>extra</span>}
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
