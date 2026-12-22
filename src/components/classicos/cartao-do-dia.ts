/* O cartão do dia pra mandar: 1080×1350, desenhado num canvas. */

import type { ClassicsView } from "@/modules/classics/application/classics-view";
import { roda, uniao, type Rect } from "./tracos";
import { FotoDoDia, pinta } from "./foto";

/** O cartão 1080×1350: desenhado num canvas solto (no diálogo fechado o Chrome ignora peso e largura da fonte) e copiado. */
export function desenhaCartao(dst: HTMLCanvasElement, view: ClassicsView, papel: string, foto: FotoDoDia, feito: number, fam: string) {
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
  linhas.forEach((ln, li) => {
    const yy = y0 + lh * (li + 1) - lh * 0.12;
    let xx = M + rec; const pos = ln.map((pw) => { const p0 = xx; xx += pw.ww + sp; return p0; });
    // o marca-texto passa uma vez por palavras seguidas, e a ponta redonda não invade a palavra de fora
    const lw = tam * 0.46, r = lw / 2;
    for (let i = 0; i < ln.length; i++) {
      if (!ln[i].m) continue;
      let j = i; while (j + 1 < ln.length && ln[j + 1].m) j++;
      const ini = pos[i] - 6 + r, fim = pos[j] + ln[j].ww + 6 - r;
      x.save(); x.strokeStyle = "#f3d31b"; x.globalAlpha = 0.92; x.lineCap = "round"; x.lineWidth = lw; x.beginPath(); x.moveTo(ini, yy - tam * 0.3); x.lineTo(Math.max(ini, fim), yy - tam * 0.34); x.stroke(); x.restore();
      i = j;
    }
    ln.forEach((pw, k) => { x.textAlign = "left"; x.fillText(pw.w, pos[k], yy); caixas.push({ x: pos[k], y: yy - tam * 0.74, w: pw.ww, h: tam * 0.76 }); });
  });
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
  const linhaPl: Array<[string, string]> = [[`${today.progress.heard.length}/${today.edition?.tracks.length ?? 0}`, "faixas"], [`${Math.floor(feito / 60)}'`, "minutos"], [String(view.season.streak), view.season.streak === 1 ? "dia na sequência" : "dias na sequência"]];
  linhaPl.forEach(([n, r], i) => { const yy = fy + i * (fh / 3); fonte(900, nT, "extra-condensed"); x.textAlign = "left"; x.fillText(n, cx0, yy + nT * 0.82); fonte(700, 19); esp("3px"); x.fillText(r.toUpperCase(), cx0, yy + nT * 0.82 + 30); esp("0px"); if (i < 2) x.fillRect(cx0, yy + fh / 3 - 12, W - M - cx0, 1.5); });
  x.fillRect(M, H - 110, W - 2 * M, 3);
  fonte(880, 44, "condensed"); x.textAlign = "left"; x.fillText("arcadium", M, H - 52); fonte(500, 22); x.textAlign = "right"; x.fillText("o jornal da tua jornada", W - M, H - 58);
  const d = dst.getContext("2d")!; d.clearRect(0, 0, W, H); d.drawImage(c, 0, 0);
}
