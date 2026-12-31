import type { Box, TextLine } from "./gestures";
import type { TracePlan } from "./trace";

/*
 * Medir a tela para o traço. Tudo relativo a uma origem (o palco da tela),
 * que rola junto com o conteúdo: as coordenadas não mudam com a rolagem.
 */

export function boxOf(element: Element, origin: DOMRect): Box {
  const rect = element.getBoundingClientRect();
  return { left: rect.left - origin.left, top: rect.top - origin.top, width: rect.width, height: rect.height };
}

/**
 * Onde ficam as maiúsculas e a linha de base de cada linha de um trecho.
 * A caixa que o navegador devolve é a da linha inteira; a faixa exata
 * precisa da métrica da fonte, que o canvas mede com a própria fonte.
 */
export function textLines(element: HTMLElement, origin: DOMRect): { lines: TextLine[]; size: number } {
  const style = getComputedStyle(element);
  const size = Number.parseFloat(style.fontSize);
  let ascent = size * 0.88;
  let cap = size * 0.7;
  const context = document.createElement("canvas").getContext("2d");
  if (context) {
    context.font = `${style.fontWeight} ${size}px ${style.fontFamily}`;
    const probe = context.measureText("H");
    if (probe.fontBoundingBoxAscent) ascent = probe.fontBoundingBoxAscent;
    if (probe.actualBoundingBoxAscent) cap = probe.actualBoundingBoxAscent;
  }

  // só os pedaços de texto: a caixa de uma palavra solta tem outra altura e contaria a mesma linha duas vezes
  const range = document.createRange(), pieces: Array<{ left: number; right: number; top: number }> = [];
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const { x, y } = inFlight(node.parentElement, element);
    range.selectNodeContents(node);
    for (const rect of Array.from(range.getClientRects())) {
      if (rect.width >= 1) pieces.push({ left: rect.left - x, right: rect.right - x, top: rect.top - y });
    }
  }

  const lines = joinRows(pieces, size)
    .map((row) => {
      const baseline = row.top - origin.top + ascent;
      return { left: row.left - origin.left, right: row.right - origin.left, capTop: baseline - cap, baseline };
    });
  return { lines, size };
}

/** Quanto uma palavra que ainda está entrando está fora do lugar dela: a caneta mede onde ela vai parar. */
function inFlight(from: Element | null, until: Element): { x: number; y: number } {
  let x = 0, y = 0;
  for (let node = from; node && node !== until; node = node.parentElement) {
    if (!node.getAnimations().length) continue;
    const { transform } = getComputedStyle(node);
    if (transform === "none") continue;
    const matrix = new DOMMatrix(transform);
    x += matrix.m41;
    y += matrix.m42;
  }
  return { x, y };
}

/** Os pedaços da mesma linha viram uma linha só, de cima pra baixo. */
export function joinRows(pieces: Array<{ left: number; right: number; top: number }>, size: number): Array<{ left: number; right: number; top: number }> {
  const rows: Array<{ left: number; right: number; top: number }> = [];
  for (const piece of pieces) {
    const row = rows.find((candidate) => Math.abs(candidate.top - piece.top) < size * 0.3);
    if (row) {
      row.left = Math.min(row.left, piece.left);
      row.right = Math.max(row.right, piece.right);
    } else {
      rows.push({ ...piece });
    }
  }
  return rows.sort((a, b) => a.top - b.top);
}

/** Duas medidas da mesma pose que caem no mesmo lugar, a um pixel e pouco. */
export function sameGeometry(a: TracePlan, b: TracePlan): boolean {
  const ends = (plan: TracePlan) => [
    ...plan.gestures.flatMap((gesture) => gesture.strokes.flatMap((stroke) => [stroke[0], stroke[stroke.length - 1]])),
    ...(plan.wave ? [plan.wave.base[0], plan.wave.base[plan.wave.base.length - 1]] : []),
  ];
  const [left, right] = [ends(a), ends(b)];
  return (
    left.length === right.length &&
    left.every((point, index) => Math.abs(point.x - right[index].x) < 1.5 && Math.abs(point.y - right[index].y) < 1.5)
  );
}

/** A frase e o trecho que ele grifa: o fim dela, sem palavra de uma ou duas letras sozinha. */
export function splitTail(text: string): { plain: string; tail: string } {
  const words = text.split(/\s+/).filter(Boolean);
  const marks = words.length >= 3 && words[words.length - 2].replace(/[^\p{L}\p{N}]/gu, "").length > 2 ? 2 : 1;
  return { plain: words.slice(0, words.length - marks).join(" "), tail: words.slice(words.length - marks).join(" ") };
}

const fold = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
const isWordChar = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);

/**
 * Onde, na frase, está o que a prova sustenta: o primeiro dos nomes que
 * aparece inteiro, do jeito que está escrito (caixa e acento da frase).
 * É ali que ele grifa — a luz vai no que o dado prova, não no fim da frase.
 */
export function findMark(text: string, candidates: string[]): { start: number; end: number } | null {
  for (const candidate of candidates) {
    const target = fold(candidate.replace(/\s*[([].*?[)\]]/g, "").trim());
    if (target.length < 3) continue;
    for (let start = 0; start < text.length; start += 1) {
      if (isWordChar(text[start - 1]) || fold(text[start]) !== target[0]) continue;
      for (let end = start + 1; end <= text.length; end += 1) {
        const piece = fold(text.slice(start, end));
        if (piece.length > target.length) break;
        if (piece === target && !isWordChar(text[end])) return { start, end };
      }
    }
  }
  return null;
}

/** A frase em três pedaços: antes, o grifado e depois. Sem nome da prova na frase, ele grifa o fim. */
export function markPieces(text: string, candidates?: string[]): { before: string; marked: string; after: string } {
  const found = candidates ? findMark(text, candidates) : null;
  if (found) {
    return { before: text.slice(0, found.start), marked: text.slice(found.start, found.end), after: text.slice(found.end) };
  }
  const { plain, tail } = splitTail(text);
  return { before: plain ? `${plain} ` : "", marked: tail, after: "" };
}

/** Nome curto para caber numa anotação: sem "(The Remaster)", sem "(feat. …)". */
export function shorten(text: string, max = 18): string {
  const bare = text.replace(/\s*[([].*?[)\]]/g, "").trim() || text;
  return bare.length > max ? `${bare.slice(0, max - 1).trimEnd()}…` : bare;
}
