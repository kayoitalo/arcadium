// Acha, pra cada disco do catálogo do Clássico, a edição original com mais imagens no Cover Art Archive:
// frente, verso, selo (só de vinil) e a parte de dentro da capa dupla.
// Roda uma vez, retoma de onde parou, e grava em edicoes.json. A revisão é na folha de contato (folha.mjs).
//
//   node edicoes/busca.mjs            (todos)
//   node edicoes/busca.mjs dark-side  (só alguns, pra testar)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..", "..", "..");
const SAIDA = join(AQUI, "edicoes.json");
// node edicoes/busca.mjs --repesca   →  de novo, mais solto, só os que ficaram sem imagem
const REPESCA = process.argv.includes("--repesca");
// node edicoes/busca.mjs --confere   →  revê o grupo de todos e refaz os que estavam no grupo errado
const CONFERE = process.argv.includes("--confere");
const UA = { "User-Agent": "ArcadiumPrototype/0.1 ( classicos-edicoes )", Accept: "application/json" };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// ── o catálogo: a("key", "Artista", "Título", ano, ...) ──
const fonte = readFileSync(join(RAIZ, "src/modules/classics/domain/catalog.ts"), "utf8");
const STR = String.raw`"((?:[^"\\]|\\.)*)"`;
const re = new RegExp(String.raw`^\s*a\(${STR},\s*${STR},\s*${STR},\s*(\d{4}),\s*"([a-z]+)"`, "gm");
const DISCOS = [...fonte.matchAll(re)].map((m) => ({ key: m[1], artista: m[2].replace(/\\"/g, '"'), titulo: m[3].replace(/\\"/g, '"'), ano: Number(m[4]), genero: m[5] }));
// na ordem em que saem no Clássico: o pickAlbum pega o primeiro que ainda não saiu do caderno do dia,
// então vem o 1º de cada caderno, depois o 2º de cada um, e assim por diante
const posicao = new Map(), visto = {};
for (const d of DISCOS) { visto[d.genero] = (visto[d.genero] ?? 0) + 1; posicao.set(d.key, visto[d.genero]); }
const NA_ORDEM = [...DISCOS].sort((x, y) => posicao.get(x.key) - posicao.get(y.key));

// ── as chamadas, no ritmo que cada serviço pede ──
let filaMB = Promise.resolve();
// o MusicBrainz pede uma chamada por segundo: espaça o começo de cada uma, sem esperar a anterior responder
function mb(caminho) {
  const vez = filaMB;
  filaMB = vez.then(() => espera(1100));
  return vez.then(() => mbAgora(caminho));
}
async function mbAgora(caminho) {
  for (let t = 1; t <= 5; t++) {
    try {
      const r = await fetch(`https://musicbrainz.org/ws/2/${caminho}`, { headers: UA, signal: AbortSignal.timeout(20000) });
      if (r.status === 503 || r.status === 429) { await espera(3000 * t); continue; }
      if (!r.ok) return null;
      return await r.json();
    } catch { await espera(2000 * t); }
  }
  return null;
}
// o Cover Art Archive responde devagar (2 a 5 s) e segura quem pede demais: no máximo 4 de uma vez
let abertas = 0; const esperando = [];
async function caa(id) {
  while (abertas >= 4) await new Promise((r) => esperando.push(r));
  abertas++;
  try { return await caaAgora(id); } finally { abertas--; esperando.shift()?.(); }
}
async function caaAgora(id) {
  for (let t = 1; t <= 3; t++) {
    try {
      const r = await fetch(`https://coverartarchive.org/release/${id}`, { headers: UA, signal: AbortSignal.timeout(20000) });
      await espera(350);
      if (r.status === 404) return null;
      if (!r.ok) { await espera(2000 * t); continue; }
      return (await r.json()).images;
    } catch { await espera(2000 * t); }
  }
  return null;
}
const lucene = (s) => s.replace(/([+\-&|!(){}[\]^"~*?:\\/])/g, "\\$1");
const norm = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const anoDe = (d) => Number(String(d || "").slice(0, 4)) || null;

// ── as peças de uma edição, pelas imagens dela ──
const DENTRO = /inside|inner|gatefold|interior|dentro|aberta|spread|centre|center/i;
function pecas(imgs, vinil) {
  const de = (tipo) => imgs.filter((i) => i.types.includes(tipo));
  const frente = de("Front")[0] ?? null;
  const verso = de("Back").find((i) => !i.types.includes("Spine")) ?? de("Back")[0] ?? null;
  const selos = vinil ? de("Medium").filter((i) => !i.types.includes("Matrix/Runout")) : [];
  const dentro = imgs.filter((i) => (i.types.includes("Other") || i.types.includes("Booklet") || i.types.includes("Liner") || i.types.includes("Tray")) && DENTRO.test(i.comment || ""));
  const enx = (i) => i && { id: String(i.id), tipos: i.types, comentario: i.comment || "", t500: i.thumbnails?.["500"] || i.thumbnails?.large || null, t1200: i.thumbnails?.["1200"] || null, original: i.image };
  return { frente: enx(frente), verso: enx(verso), selos: selos.slice(0, 4).map(enx), dentro: dentro.slice(0, 3).map(enx), total: imgs.length };
}
// a edição do dia do lançamento é a original; antes dela ninguém prensou
const pontos = (p, ed, ano, estreia) =>
  (p.frente ? 2 : 0) + (p.verso ? 3 : 0) + Math.min(p.selos.length, 2) * 1.5 + (p.dentro.length ? 2.5 : 0)
  + (ed.vinil ? 2 : 0) + (ed.ano === ano ? 3 : ed.ano && Math.abs(ed.ano - ano) <= 1 ? 1.5 : 0) + (ed.oficial ? 0.5 : 0) + (estreia && ed.data === estreia ? 2.5 : estreia && estreia.length > 4 && ed.data.slice(0, 7) === estreia.slice(0, 7) ? 1 : 0);

// ── um disco ──
// os que o MusicBrainz conhece por outro nome (ou com outro nome de artista na época)
const OUTRO_NOME = {
  tabua: [["A Tábua de Esmeralda", "Jorge Ben"]],
  tropicalia: [["Tropicália ou Panis et Circencis", "Caetano Veloso"], ["Tropicália ou Panis et Circencis", ""]],
  "elis-tom": [["Elis & Tom", "Elis Regina"]],
  "talking-timbuktu": [["Talking Timbuktu", "Ali Farka Touré"]],
  "otis-blue": [["Otis Blue / Otis Redding Sings Soul", "Otis Redding"], ["Otis Blue", "Otis Redding"]],
  cross: [["Cross", "Justice"], ["†", "Justice"]],
  "divina-comedia": [["A Divina Comédia ou Ando Meio Desligado", "Mutantes"]],
  "leandro-leonardo-4": [["Leandro & Leonardo", "Leandro & Leonardo"], ["Leandro e Leonardo Vol. 4", "Leandro e Leonardo"]],
  "babylon-by-gus": [["Babylon by Gus, Vol. 1: O Ano do Macaco", "Black Alien"], ["Babylon by Gus", "Black Alien"]],
  culture: [["Culture", "Migos"]],
  realidade: [["Realidade", "Marília Mendonça"]],
  "afro-sambas": [["Os Afro-Sambas", "Baden Powell"], ["Os Afro-Sambas de Baden e Vinícius", "Baden Powell"]],
  "funk-brasil": [["Funk Brasil", "DJ Marlboro"], ["Funk Brasil", ""]],
  "lado-b": [["O Lado B do Hip Hop", ""]],
};
// o grupo certo é o álbum mesmo: uma coletânea ou um remix com o mesmo nome (o "Black Sabbath" de clube alemão) tem poucas edições
const SECUNDARIO = /^(Compilation|Remix|DJ-mix)$/;
const faixaN = (n) => (n >= 20 ? 3 : n >= 6 ? 2 : n >= 2 ? 1 : 0);
const ordena = (d) => (x, y) => Number(y.igual) - Number(x.igual) || Number(y.album) - Number(x.album) || Number(x.extra) - Number(y.extra)
  || faixaN(y.n) - faixaN(x.n) || Math.abs((x.ano ?? 9999) - d.ano) - Math.abs((y.ano ?? 9999) - d.ano) || y.n - x.n || (y.g.score ?? 0) - (x.g.score ?? 0);
async function grupos(d, solto) {
  const pares = [[d.titulo, d.artista], ...(solto ? OUTRO_NOME[d.key] ?? [] : [])];
  const achados = new Map();
  for (const [t, a] of pares) {
    const qs = [`releasegroup:"${lucene(t)}"${a ? ` AND artist:"${lucene(a)}"` : ""}`];
    if (solto) qs.push(`${lucene(t)}${a ? ` AND artist:(${lucene(a)})` : ""}`);
    for (const q of qs) {
      const rg = await mb(`release-group?fmt=json&limit=10&query=${encodeURIComponent(q)}`);
      for (const g of rg?.["release-groups"] || []) if (!achados.has(g.id))
        achados.set(g.id, { g, ano: anoDe(g["first-release-date"]), album: g["primary-type"] === "Album", igual: norm(g.title) === norm(t) || norm(g.title) === norm(d.titulo), n: g.count ?? 0, extra: (g["secondary-types"] || []).some((t) => SECUNDARIO.test(t)) });
    }
  }
  return [...achados.values()].sort(ordena(d));
}
// a 2ª rodada: busca mais solta, com os outros nomes, e tenta até 4 grupos (o primeiro às vezes é um pirata com uma edição só)
async function busca(d) {
  const solto = REPESCA || (CONFERE && Boolean(OUTRO_NOME[d.key]));
  const lista = await grupos(d, solto);
  const antes = feito[d.key];
  // a conferência só troca de grupo quando o novo é o álbum mesmo e tem mais edições; uma consulta que falhou não apaga nada
  if (CONFERE && antes && (!lista.length || antes.grupo === lista[0].g.id || !lista[0].igual || lista[0].n <= (antes.edicoes ?? 0))) return antes;
  if (!lista.length) return { ...d, status: "sem-grupo" };
  if (CONFERE) console.log(`  ${d.key}: ${feito[d.key]?.grupoTitulo ?? "?"} (${feito[d.key]?.edicoes ?? 0} edições) → ${lista[0].g.title} (${lista[0].n} edições)`);
  let ultimo;
  for (const { g } of lista.slice(0, solto ? 4 : 1)) {
    const r = await doGrupo(d, g);
    if (r.status === "ok") return r;
    ultimo = r;
  }
  return CONFERE && antes?.status === "ok" ? antes : ultimo;
}
async function doGrupo(d, grupo) {
  // todas as edições do álbum, com formato e se têm imagens
  let eds = [];
  for (let off = 0; off < 200; off += 100) {
    const r = await mb(`release?fmt=json&limit=100&offset=${off}&release-group=${grupo.id}&inc=media+labels`);
    const lote = r?.releases || [];
    eds.push(...lote);
    if (lote.length < 100) break;
  }
  const cand = eds.map((e) => {
    const formatos = (e.media || []).map((m) => m.format || "?");
    const c = e["cover-art-archive"] || {};
    return { id: e.id, data: e.date || "", ano: anoDe(e.date), pais: e.country || "", formatos, vinil: formatos.some((f) => /vinyl/i.test(f)), oficial: e.status === "Official",
      selo: (e["label-info"] || []).map((l) => [l.label?.name, l["catalog-number"]].filter(Boolean).join(" ")).filter(Boolean).join(", "),
      arte: Boolean(c.artwork), n: c.count || 0, temFrente: Boolean(c.front), temVerso: Boolean(c.back) };
  }).filter((c) => c.arte);
  if (!cand.length) return { ...d, status: "sem-imagens", grupo: grupo.id, edicoes: eds.length };
  // pré-seleção pelo que a lista já diz, depois as imagens de verdade das melhores
  const estreia = grupo["first-release-date"] || "";
  const pre = (c) => (estreia && c.data === estreia ? 2.5 : 0) + (c.temVerso ? 3 : 0) + (c.temFrente ? 1 : 0) + (c.vinil ? 3 : 0) + (c.ano === d.ano ? 3 : c.ano && Math.abs(c.ano - d.ano) <= 1 ? 1.5 : 0) + Math.min(c.n, 8) * 0.25;
  const top = cand.sort((x, y) => pre(y) - pre(x)).slice(0, 6);
  // uma por vez, na ordem da pré-seleção; para quando achar a edição de estreia completa
  const vistos = [];
  for (const c of top.slice(0, 4)) {
    const imgs = await caa(c.id);
    if (!imgs?.length) continue;
    const p = pecas(imgs, c.vinil);
    vistos.push({ ed: c, p, pts: pontos(p, c, d.ano, estreia) });
    if (p.frente && p.verso && (!c.vinil || p.selos.length >= 2) && (c.data === estreia || c.ano === d.ano) && vistos.length >= 1 && p.dentro.length + (c.vinil ? 1 : 0) >= 1) break;
  }
  if (!vistos.length) return { ...d, status: "sem-imagens", grupo: grupo.id, edicoes: eds.length };
  vistos.sort((x, y) => y.pts - x.pts);
  const [melhor, ...resto] = vistos;
  return {
    ...d, status: "ok", grupo: grupo.id, grupoTitulo: grupo.title, edicoes: eds.length,
    edicao: { ...melhor.ed, pontos: Math.round(melhor.pts * 10) / 10 }, imagens: melhor.p,
    alternativas: resto.slice(0, 3).map((v) => ({ id: v.ed.id, data: v.ed.data, pais: v.ed.pais, formatos: v.ed.formatos, selo: v.ed.selo, pontos: Math.round(v.pts * 10) / 10, tem: { verso: Boolean(v.p.verso), selos: v.p.selos.length, dentro: v.p.dentro.length } })),
  };
}

// ── o lote, retomando ──
const feito = existsSync(SAIDA) ? JSON.parse(readFileSync(SAIDA, "utf8")) : {};
const so = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const fila = NA_ORDEM.filter((d) => (so.length ? so.includes(d.key) : REPESCA ? feito[d.key]?.status !== "ok" : CONFERE ? true : !feito[d.key]));
console.log(`${DISCOS.length} discos no catálogo, ${fila.length} pra buscar`);
let n = 0, prox = 0;
// seis discos andando juntos: enquanto um espera o Cover Art Archive, o outro usa a vez no MusicBrainz
async function trabalhador() {
  while (prox < fila.length) {
  const d = fila[prox++];
  n++;
  let r;
  try { r = await busca(d); } catch (e) { r = { ...d, status: "erro", erro: String(e) }; }
  feito[d.key] = r;
  writeFileSync(SAIDA, JSON.stringify(feito, null, 1));
  const i = r.imagens;
  console.log(`${n}/${fila.length} ${d.key}: ${r.status}${i ? ` · ${r.edicao.data} ${r.edicao.pais} ${r.edicao.formatos.join("+")} · verso ${i.verso ? "sim" : "não"} · selos ${i.selos.length} · dentro ${i.dentro.length}` : ""}`);
  }
}
await Promise.all(Array.from({ length: 6 }, trabalhador));
const v = Object.values(feito);
console.log(`fim: ${v.filter((x) => x.status === "ok").length} com imagens, ${v.filter((x) => x.imagens?.verso).length} com verso, ${v.filter((x) => x.imagens?.selos.length).length} com selo de vinil, ${v.filter((x) => x.imagens?.dentro.length).length} com parte de dentro`);
