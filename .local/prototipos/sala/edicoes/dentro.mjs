// A segunda passada, só pra parte de dentro: a busca aceita como dentro só a imagem cujo comentário
// diz "inside" ou "gatefold", e muita foto boa vem sem comentário nenhum.
//
//   node edicoes/dentro.mjs            (todos os que ainda não têm parte de dentro)
//   node edicoes/dentro.mjs miseducation whats-going-on   (só alguns)
//
// Pra cada disco grava em edicoes.json:
//   embalagem   a do MusicBrainz na edição escolhida ("Gatefold Cover", "Cardboard/Paper Sleeve", "Jewel Case"...)
//   tipo        "dupla" (capa dupla), "simples" (capa simples: o encarte do Arcadium sai por escolha),
//               "cd" (edição em CD: o lado de dentro é o encarte de páginas) ou "?" (ninguém registrou)
//   candidatas  as imagens que podem ser a parte de dentro, da edição escolhida, das alternativas e de
//               até duas edições em capa dupla do mesmo álbum. Quem escolhe é a revisão (revisa.mjs).
import { readFileSync, renameSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const AQUI = dirname(fileURLToPath(import.meta.url));
const SAIDA = join(AQUI, "edicoes.json");
const UA = { "User-Agent": "ArcadiumPrototype/0.1 ( classicos-edicoes )", Accept: "application/json" };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
// no Windows o arquivo às vezes está preso (a revisão lendo, o antivírus): grava ao lado e troca, tentando de novo
// uma gravação por vez: dois trabalhadores não disputam o mesmo .tmp
let gravando = Promise.resolve();
const grava = (dados) => (gravando = gravando.then(() => gravaJa(dados)));
async function gravaJa(dados) {
  const tmp = SAIDA + ".tmp";
  for (let t = 1; ; t++) {
    try { writeFileSync(tmp, JSON.stringify(dados, null, 1)); renameSync(tmp, SAIDA); return; }
    catch (e) { if (t >= 8) throw e; await espera(250 * t); }
  }
}

// o mesmo ritmo da busca: uma chamada por segundo no MusicBrainz, no máximo 4 abertas no Cover Art Archive
let filaMB = Promise.resolve();
function mb(caminho) {
  const vez = filaMB;
  filaMB = vez.then(() => espera(1100));
  return vez.then(async () => {
    for (let t = 1; t <= 5; t++) {
      try {
        const r = await fetch(`https://musicbrainz.org/ws/2/${caminho}`, { headers: UA, signal: AbortSignal.timeout(20000) });
        if (r.status === 503 || r.status === 429) { await espera(3000 * t); continue; }
        if (!r.ok) return null;
        return await r.json();
      } catch { await espera(2000 * t); }
    }
    return null;
  });
}
let abertas = 0; const esperando = [];
async function caa(id) {
  while (abertas >= 4) await new Promise((r) => esperando.push(r));
  abertas++;
  try {
    for (let t = 1; t <= 3; t++) {
      try {
        const r = await fetch(`https://coverartarchive.org/release/${id}`, { headers: UA, signal: AbortSignal.timeout(20000) });
        await espera(350);
        if (r.status === 404) return [];
        if (!r.ok) { await espera(2000 * t); continue; }
        return (await r.json()).images ?? [];
      } catch { await espera(2000 * t); }
    }
    return null;
  } finally { abertas--; esperando.shift()?.(); }
}

// o que não é parte de dentro nenhuma: frente, verso, o disco, a lombada, adesivo, obi, a matriz
const FORA = new Set(["Front", "Back", "Medium", "Matrix/Runout", "Spine", "Sticker", "Obi", "Watermark", "Track", "Raw/Unedited", "Poster"]);
const COMENTARIO_FORA = /\b(front|back|rear|cd|disc|label|obi|sticker|hype|matrix|runout|barcode|spine|shrink|sleeve front|sleeve back)\b/i;
function candidatas(imgs, ed, cd) {
  return imgs.filter((i) => {
    if (i.types.some((t) => FORA.has(t))) return false;
    if (cd && i.types.includes("Tray")) return false; // a bandeja de baixo do CD não é o lado de dentro de ninguém
    return !COMENTARIO_FORA.test(i.comment || "");
  }).map((i) => ({
    id: String(i.id), tipos: i.types, comentario: i.comment || "",
    t250: i.thumbnails?.["250"] || i.thumbnails?.small || null,
    t500: i.thumbnails?.["500"] || i.thumbnails?.large || null, t1200: i.thumbnails?.["1200"] || null, original: i.image,
    edicao: { id: ed.id, data: ed.data, pais: ed.pais, formatos: ed.formatos },
  }));
}

const tipoDe = (embalagem, formatos) =>
  embalagem === "Gatefold Cover" ? "dupla"
  : embalagem === "Cardboard/Paper Sleeve" && formatos.some((f) => /vinyl/i.test(f)) ? "simples"
  : formatos.length && formatos.every((f) => /CD/.test(f)) ? "cd"
  : "?";

async function umDisco(d) {
  // as edições do álbum, com a embalagem de cada uma (o browse da busca já trazia, mas não guardava)
  const eds = [];
  for (let off = 0; off < 200; off += 100) {
    const r = await mb(`release?fmt=json&limit=100&offset=${off}&release-group=${d.grupo}&inc=media`);
    if (!r) return null;
    eds.push(...(r.releases ?? []));
    if ((r.releases ?? []).length < 100) break;
  }
  const porId = new Map(eds.map((e) => [e.id, e]));
  const escolhida = porId.get(d.edicao.id);
  const embalagem = escolhida?.packaging ?? null;
  const tipo = tipoDe(embalagem, d.edicao.formatos);
  if (d.imagens.dentro.length) return { embalagem, tipo, candidatas: [] };
  const cd = tipo === "cd";
  // onde procurar: a escolhida, as alternativas e até duas edições em capa dupla com fotos além de frente e verso
  const ed = (e) => ({ id: e.id, data: e.date || "", pais: e.country || "", formatos: (e.media || []).map((m) => m.format || "?") });
  const onde = [d.edicao, ...(d.alternativas ?? [])].map((a) => ({ id: a.id, data: a.data, pais: a.pais, formatos: a.formatos }));
  if (!cd) for (const e of eds) {
    if (onde.length >= 6) break;
    const c = e["cover-art-archive"] ?? {};
    if (e.packaging === "Gatefold Cover" && c.count > 2 && !onde.some((o) => o.id === e.id)) onde.push(ed(e));
  }
  const achadas = [];
  for (const o of onde) {
    const imgs = await caa(o.id);
    if (!imgs) continue;
    achadas.push(...candidatas(imgs, o, cd));
    if (achadas.length >= 16) break;
  }
  return { embalagem, tipo, candidatas: achadas.slice(0, 16) };
}

const feito = JSON.parse(readFileSync(SAIDA, "utf8"));
const so = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const fila = Object.values(feito).filter((d) => d.status === "ok" && (so.length ? so.includes(d.key) : !("candidatas" in d)));
console.log(`${fila.length} discos pra olhar`);
let n = 0, prox = 0;
async function trabalhador() {
  while (prox < fila.length) {
    const d = fila[prox++];
    let r;
    try { r = await umDisco(d); } catch (e) { console.log(`  ${d.key}: erro ${e}`); continue; }
    n++;
    if (!r) { console.log(`${n}/${fila.length} ${d.key}: o MusicBrainz não respondeu, fica pra próxima`); continue; }
    Object.assign(feito[d.key], r);
    await grava(feito);
    console.log(`${n}/${fila.length} ${d.key}: ${r.tipo} (${r.embalagem ?? "?"}) · ${d.imagens.dentro.length ? "já tinha dentro" : `${r.candidatas.length} candidatas`}`);
  }
}
await Promise.all(Array.from({ length: 6 }, trabalhador));
const v = Object.values(feito).filter((x) => x.status === "ok");
const conta = (f) => v.filter(f).length;
console.log(`fim: ${conta((x) => x.tipo === "dupla")} em capa dupla, ${conta((x) => x.tipo === "simples")} em capa simples, ${conta((x) => x.tipo === "cd")} em CD, ${conta((x) => x.tipo === "?")} sem registro · ${conta((x) => x.candidatas?.length)} com candidatas a revisar`);
