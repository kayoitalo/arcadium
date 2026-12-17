// A revisão da parte de dentro: as candidatas que o dentro.mjs achou, disco por disco, pra escolher à vista.
//
//   node edicoes/revisa.mjs   →  abre em http://localhost:4321
//
// Cada clique grava em edicoes/revisao.json, na chave "dentro" (o "fora" fica como está).
// Uma foto aberta (as duas metades juntas) basta; foto de uma metade só pede a outra.
// Depois: node edicoes/catalogo.mjs, que leva a escolha pro app.
import { createServer } from "node:http";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const AQUI = dirname(fileURLToPath(import.meta.url));
const REVISAO = join(AQUI, "revisao.json");
const PORTA = Number(process.env.PORTA) || 4321;
const le = () => (existsSync(REVISAO) ? JSON.parse(readFileSync(REVISAO, "utf8")) : {});

function dados() {
  const tudo = JSON.parse(readFileSync(join(AQUI, "edicoes.json"), "utf8"));
  const discos = Object.values(tudo).filter((d) => d.status === "ok" && d.candidatas?.length).map((d) => ({
    key: d.key, titulo: d.titulo, artista: d.artista, ano: d.ano, tipo: d.tipo, embalagem: d.embalagem,
    edicao: d.edicao.id, frente: d.imagens.frente?.t500 ?? null, candidatas: d.candidatas,
  }));
  return { discos, dentro: le().dentro ?? {} };
}

createServer((req, res) => {
  if (req.method === "GET" && req.url === "/") { res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); return res.end(PAGINA); }
  if (req.method === "GET" && req.url === "/dados.json") { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(dados())); }
  // o lote: várias escolhas de uma vez (a sugestão aplicada em todos, ou desfeita); null apaga
  if (req.method === "POST" && req.url === "/revisao-lote") {
    let corpo = "";
    req.on("data", (c) => { corpo += c; });
    req.on("end", () => {
      try {
        const { escolhas } = JSON.parse(corpo);
        const r = le();
        r.dentro = r.dentro ?? {};
        for (const [key, ids] of Object.entries(escolhas)) { if (ids === null) delete r.dentro[key]; else r.dentro[key] = ids.map(String).slice(0, 2); }
        writeFileSync(REVISAO, JSON.stringify(r, null, 1));
        res.writeHead(204); res.end();
      } catch (e) { res.writeHead(400); res.end(String(e)); }
    });
    return;
  }
  if (req.method === "POST" && req.url === "/revisao") {
    let corpo = "";
    req.on("data", (c) => { corpo += c; });
    req.on("end", () => {
      try {
        const { key, ids } = JSON.parse(corpo);
        const r = le();
        r.dentro = r.dentro ?? {};
        if (ids === null) delete r.dentro[key]; else r.dentro[key] = ids.map(String).slice(0, 2);
        writeFileSync(REVISAO, JSON.stringify(r, null, 1));
        res.writeHead(204); res.end();
      } catch (e) { res.writeHead(400); res.end(String(e)); }
    });
    return;
  }
  res.writeHead(404); res.end();
}).listen(PORTA, "127.0.0.1", () => console.log(`a revisão da parte de dentro: http://localhost:${PORTA}`));

const PAGINA = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>A parte de dentro</title>
<style>
body{margin:0;padding:24px 4vw 80px;background:#0e0c0a;color:#ece4d4;font:15px/1.4 system-ui,sans-serif}
h1{margin:0 0 4px;font-size:28px}
.ajuda{color:#a89c88;margin:0 0 14px;max-width:80ch}
.barra{position:sticky;top:0;z-index:5;display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:10px 0;background:#0e0c0a;border-bottom:1px solid #2c2620}
.barra button{background:#1d1915;color:#cfc4b2;border:1px solid #3a322a;border-radius:20px;padding:4px 12px;font:inherit;font-size:13px;cursor:pointer}
.barra button[aria-pressed=true]{background:#efe3c8;color:#17130f;border-color:#efe3c8}
.barra .conta{margin-left:auto;color:#a89c88;font-size:13px}
.barra button.lote{background:#3a2f16;color:#f0d68a;border-color:#7a6224}
.barra button.lote:disabled{opacity:.6;cursor:wait}
section{border-bottom:1px solid #2c2620;padding:16px 0;display:grid;grid-template-columns:150px 304px 1fr;gap:16px;align-items:start}
section[data-feito]{opacity:.55}
section[data-feito]:hover{opacity:1}
h2{margin:0 0 2px;font-size:17px;grid-column:1/-1}
h2 span{font-weight:400;font-size:13px;color:#a89c88}
.ref img{width:150px;height:150px;object-fit:cover;display:block}
.ref p,.abre p{margin:4px 0 0;font-size:11.5px;color:#a89c88}
.abre .livro{width:300px;height:150px;display:flex;background:repeating-linear-gradient(45deg,#1a1612 0 8px,#141110 8px 16px);outline:1px solid #3a322a}
.abre .livro div{flex:1;background-size:cover;background-position:center}
.abre .livro div.aberta{background-size:100% 100%}
.acoes{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}
.acoes button{background:none;border:1px solid #3a322a;color:#cfc4b2;border-radius:4px;padding:3px 8px;font:inherit;font-size:12px;cursor:pointer}
.acoes button:hover{border-color:#efe3c8}
.cands{display:flex;gap:10px;flex-wrap:wrap}
figure{margin:0;width:160px;cursor:pointer;position:relative}
figure img{display:block;width:160px;height:120px;object-fit:contain;background:#1a1612;outline:2px solid transparent;outline-offset:-2px}
figure[data-sugestao] img{outline:2px dashed #b99a5e}
figure[data-escolha] img{outline:3px solid #e8c25a}
figure b{position:absolute;top:4px;left:4px;background:#e8c25a;color:#17130f;font-size:11px;padding:1px 6px;border-radius:3px}
figcaption{font-size:11px;color:#a89c88;margin-top:3px;line-height:1.3}
figcaption i{font-style:normal;color:#e0c48a}
figcaption a{color:inherit}
.vazio{color:#8d8170}
</style></head><body>
<h1>A parte de dentro</h1>
<p class="ajuda"><b>Atalho:</b> "aplicar a sugestão em todos" marca o tracejado como escolha nos discos que estão na tela sem escolha, só quando a sugestão é uma foto aberta (as duas metades juntas); os de meia página ficam pra ti. Eles continuam na tela pra revisar: clica noutra foto, em "nenhuma serve" ou em "desfazer". "desfazer o lote" volta tudo o que o atalho marcou.<br>Clica na foto da parte de dentro. Se ela vier aberta, com as duas metades, uma basta. Se vier uma metade por foto, clica na da esquerda e depois na da direita. O tracejado é a sugestão. Cada clique já grava no <code>revisao.json</code>; no fim, roda <code>node edicoes/catalogo.mjs</code>.</p>
<div class="barra" id="barra"></div>
<div id="lista"></div>
<script>
const TIPO = { dupla: "capa dupla", cd: "CD: o encarte de páginas", "?": "embalagem não registrada", simples: "capa simples" };
// a primeira página do encarte, ou a de fora, mostra a capa: não é o lado de dentro
const FORA_DO_LIVRO = /\\b(0?1|page\\s*1|cover|outside|outer|exterior)\\b/i;
const BOA = /inside|inner|gatefold|interior|spread|centre|center|page\\s*2\\b|2\\s*(&|and|-|\\+)\\s*3/i;
let D, filtro = { estado: "falta", tipos: new Set(["dupla", "cd", "?"]) };
const forma = {}; // id → largura/altura, quando a miniatura carrega
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const aberta = (id) => (forma[id] ?? 0) > 1.5;

function sugestao(d) {
  let melhor = null, nota = 0;
  for (const c of d.candidatas) {
    const n = (aberta(c.id) ? 3 : 0) + (BOA.test(c.comentario) ? 3 : 0) + (c.edicao.id === d.edicao ? 1 : 0) - (FORA_DO_LIVRO.test(c.comentario) && !BOA.test(c.comentario) ? 3 : 0);
    if (n > nota) { nota = n; melhor = c; }
  }
  return nota >= 3 ? melhor : null;
}
const agora = new Set(); // os decididos nesta visita ficam na tela até trocar o filtro
async function grava(key, ids) {
  agora.add(key);
  if (ids === null) delete D.dentro[key]; else D.dentro[key] = ids;
  await fetch("/revisao", { method: "POST", body: JSON.stringify({ key, ids }) });
  desenha();
}
function clica(d, id) {
  const atual = [...(pendente[d.key] ?? D.dentro[d.key] ?? [])];
  const i = atual.indexOf(id);
  if (i >= 0) atual.splice(i, 1); else if (atual.length < 2) atual.push(id); else atual[1] = id;
  // uma metade sozinha não fecha: espera a outra, sem gravar
  if (atual.length === 1 && !aberta(atual[0])) { pendente[d.key] = atual; desenha(); return; }
  delete pendente[d.key];
  grava(d.key, atual.length ? atual : null);
}
const pendente = {};
// o atalho: a sugestão vira escolha em todos os da tela sem escolha; o último lote dá pra desfazer inteiro
const lote = { rodando: "", ultimo: [], aviso: "" };
function mede(c) {
  if (c.id in forma) return Promise.resolve();
  return new Promise((ok) => {
    const img = new Image();
    img.onload = () => { forma[c.id] = img.naturalWidth / img.naturalHeight; ok(); };
    img.onerror = () => ok();
    img.src = c.t250 || c.t500;
  });
}
async function aplicaTodas() {
  const alvo = D.discos.filter((d) => filtro.tipos.has(d.tipo) && !(d.key in D.dentro) && !pendente[d.key]);
  const cands = alvo.flatMap((d) => d.candidatas);
  let feitas = 0;
  lote.aviso = "";
  // a sugestão depende da forma de cada foto: carrega todas antes, de 8 em 8
  for (let k = 0; k < cands.length; k += 8) {
    lote.rodando = "medindo as fotos… " + Math.min(k + 8, cands.length) + " de " + cands.length;
    desenha();
    await Promise.all(cands.slice(k, k + 8).map(mede));
  }
  const escolhas = {}, chaves = [];
  let metades = 0, sem = 0;
  for (const d of alvo) {
    const s = sugestao(d);
    if (!s) { sem++; continue; }
    if (!aberta(s.id)) { metades++; continue; }
    escolhas[d.key] = [s.id]; chaves.push(d.key);
  }
  if (chaves.length) await fetch("/revisao-lote", { method: "POST", body: JSON.stringify({ escolhas }) });
  for (const key of chaves) { D.dentro[key] = escolhas[key]; agora.add(key); }
  lote.ultimo = chaves; lote.rodando = "";
  lote.aviso = chaves.length + " marcados pela sugestão · " + metades + " de meia página e " + sem + " sem sugestão ficaram pra ti";
  desenha();
}
async function desfazLote() {
  const escolhas = Object.fromEntries(lote.ultimo.map((key) => [key, null]));
  await fetch("/revisao-lote", { method: "POST", body: JSON.stringify({ escolhas }) });
  for (const key of lote.ultimo) delete D.dentro[key];
  lote.aviso = lote.ultimo.length + " desfeitos"; lote.ultimo = [];
  desenha();
}

function livro(d, ids) {
  const c = ids.map((id) => d.candidatas.find((x) => x.id === id)).filter(Boolean);
  if (!c.length) return '<div class="livro"></div>';
  if (c.length === 1 && aberta(c[0].id)) return '<div class="livro"><div class="aberta" style="background-image:url(' + esc(c[0].t500 || c[0].t250) + ')"></div></div>';
  return '<div class="livro">' + c.map((x) => '<div style="background-image:url(' + esc(x.t500 || x.t250) + ')"></div>').join("") + (c.length === 1 ? "<div></div>" : "") + "</div>";
}
function desenha() {
  const lista = D.discos.filter((d) => filtro.tipos.has(d.tipo) && (filtro.estado === "todos" || (filtro.estado === "falta") === !(d.key in D.dentro) || (filtro.estado === "falta" && agora.has(d.key))));
  const feitos = D.discos.filter((d) => d.key in D.dentro).length;
  document.getElementById("barra").innerHTML =
    [["falta", "a revisar"], ["feito", "revisados"], ["todos", "todos"]].map(([k, t]) => '<button data-estado="' + k + '" aria-pressed="' + (filtro.estado === k) + '">' + t + "</button>").join("")
    + " · " + Object.entries(TIPO).map(([k, t]) => '<button data-tipo="' + esc(k) + '" aria-pressed="' + filtro.tipos.has(k) + '">' + t + " (" + D.discos.filter((d) => d.tipo === k).length + ")</button>").join("")
    + ' · <button class="lote" data-lote' + (lote.rodando ? " disabled" : "") + ">" + (lote.rodando ? esc(lote.rodando) : "aplicar a sugestão em todos") + "</button>"
    + (lote.ultimo.length && !lote.rodando ? ' <button data-deslote>desfazer o lote (' + lote.ultimo.length + ")</button>" : "")
    + (lote.aviso ? ' <span class="conta" style="margin-left:0">' + esc(lote.aviso) + "</span>" : "")
    + '<span class="conta">' + feitos + " de " + D.discos.length + " revisados · " + lista.length + " na tela</span>";
  document.getElementById("lista").innerHTML = lista.map((d) => {
    const ids = pendente[d.key] ?? D.dentro[d.key] ?? [], sug = sugestao(d);
    const estado = d.key in D.dentro ? (D.dentro[d.key].length ? "escolhida" : "nenhuma serve") : pendente[d.key] ? "falta a metade da direita" : "a revisar";
    return '<section data-key="' + esc(d.key) + '"' + (d.key in D.dentro ? " data-feito" : "") + ">"
      + "<h2>" + esc(d.titulo) + " <span>" + esc(d.artista) + " · " + d.ano + " · " + TIPO[d.tipo] + (d.embalagem ? " (" + esc(d.embalagem) + ")" : "") + " · <code>" + esc(d.key) + "</code></span></h2>"
      + '<div class="ref">' + (d.frente ? '<img src="' + esc(d.frente) + '" alt="">' : "") + "<p>a capa da edição escolhida</p></div>"
      + '<div class="abre">' + livro(d, ids) + "<p>assim abre: " + estado + '</p><div class="acoes">'
      + (sug && !ids.length ? '<button data-usa="' + esc(sug.id) + '">usar a sugestão</button>' : "")
      + '<button data-nenhuma>nenhuma serve</button>' + (d.key in D.dentro || pendente[d.key] ? "<button data-limpa>desfazer</button>" : "") + "</div></div>"
      + '<div class="cands">' + d.candidatas.map((c) => {
        const n = ids.indexOf(c.id);
        const outra = c.edicao.id !== d.edicao ? "<i>outra edição: " + esc(c.edicao.data) + " " + esc(c.edicao.pais) + " " + esc(c.edicao.formatos.join("+")) + "</i><br>" : "";
        return '<figure data-id="' + esc(c.id) + '"' + (n >= 0 ? " data-escolha" : sug && sug.id === c.id ? " data-sugestao" : "") + ">"
          + (n >= 0 ? "<b>" + (ids.length === 1 && aberta(c.id) ? "aberta" : n ? "direita" : "esquerda") + "</b>" : "")
          + '<span data-ph="' + esc(c.id) + '"></span>'
          + "<figcaption>" + outra + esc(c.tipos.join("/") || "sem tipo") + (c.comentario ? " · " + esc(c.comentario) : "")
          + (c.id in forma ? " · " + (aberta(c.id) ? "aberta" : "uma metade") : "") + ' · <a href="' + esc(c.original) + '" target="_blank" rel="noreferrer">grande</a></figcaption></figure>';
      }).join("") + "</div></section>";
  }).join("") || '<p class="vazio">Nada aqui com esse filtro.</p>';
  // as fotos são sempre as mesmas: redesenhar não recarrega nenhuma
  for (const ph of document.querySelectorAll("[data-ph]")) ph.replaceWith(foto(ph.dataset.ph, ph.closest("section").dataset.key));
}
const fotos = new Map();
function foto(id, key) {
  if (fotos.has(id)) return fotos.get(id);
  const c = D.discos.find((d) => d.key === key).candidatas.find((x) => x.id === id);
  const img = new Image(); img.alt = ""; img.decoding = "async"; img.loading = "lazy";
  // a forma de cada foto só se sabe carregando: quando chega, redesenha a sugestão
  img.addEventListener("load", () => { forma[id] = img.naturalWidth / img.naturalHeight; agenda(); }, { once: true });
  img.src = c.t250 || c.t500;
  fotos.set(id, img);
  return img;
}
let vez = 0;
const agenda = () => { cancelAnimationFrame(vez); vez = requestAnimationFrame(() => { const y = scrollY; desenha(); scrollTo(0, y); }); };

document.addEventListener("click", (e) => {
  const t = e.target;
  if (t.closest("a")) return;
  if ("lote" in t.dataset) { if (!lote.rodando) void aplicaTodas(); return; }
  if ("deslote" in t.dataset) { void desfazLote(); return; }
  if (t.dataset.estado) { filtro.estado = t.dataset.estado; agora.clear(); return desenha(); }
  if (t.dataset.tipo) { filtro.tipos.has(t.dataset.tipo) ? filtro.tipos.delete(t.dataset.tipo) : filtro.tipos.add(t.dataset.tipo); return desenha(); }
  const sec = t.closest("section"); if (!sec) return;
  const d = D.discos.find((x) => x.key === sec.dataset.key);
  if (t.dataset.usa) { const c = d.candidatas.find((x) => x.id === t.dataset.usa); return aberta(c.id) ? grava(d.key, [c.id]) : clica(d, c.id); }
  if ("nenhuma" in t.dataset) { delete pendente[d.key]; return grava(d.key, []); }
  if ("limpa" in t.dataset) { delete pendente[d.key]; return grava(d.key, null); }
  const fig = t.closest("figure"); if (fig) clica(d, fig.dataset.id);
});
fetch("/dados.json").then((r) => r.json()).then((x) => { D = x; desenha(); });
</script>
</body></html>`;
