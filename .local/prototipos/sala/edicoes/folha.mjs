// A folha de contato da busca: cada disco com a edição escolhida e as imagens dela, pra revisar à vista.
//   node edicoes/folha.mjs   →  edicoes/folha.html (as imagens vêm direto do Cover Art Archive)
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const AQUI = dirname(fileURLToPath(import.meta.url));
const dados = JSON.parse(readFileSync(join(AQUI, "edicoes.json"), "utf8"));
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fig = (i, rotulo) => i
  ? `<figure><a href="${esc(i.original)}" target="_blank" rel="noreferrer"><img loading="lazy" src="${esc(i.t500)}" alt=""></a><figcaption>${rotulo}${i.comentario ? ` · ${esc(i.comentario)}` : ""}</figcaption></figure>`
  : `<figure class="falta"><div></div><figcaption>${rotulo}: não tem</figcaption></figure>`;

const lista = Object.values(dados).sort((a, b) => a.ano - b.ano || a.titulo.localeCompare(b.titulo));
const conta = (f) => lista.filter(f).length;
const linhas = lista.map((d) => {
  const cab = `<h2>${esc(d.titulo)} <span>${esc(d.artista)} · ${d.ano} · <code>${esc(d.key)}</code></span></h2>`;
  if (d.status !== "ok") return `<section class="sem">${cab}<p>${d.status === "sem-grupo" ? "não achou o álbum no MusicBrainz" : d.status === "sem-imagens" ? `nenhuma das ${d.edicoes ?? 0} edições tem imagem` : esc(d.erro)}: fica a capa do Clássico</p></section>`;
  const e = d.edicao, i = d.imagens;
  const alt = d.alternativas?.length ? `<p class="alt">alternativas: ${d.alternativas.map((a) => `<a href="https://musicbrainz.org/release/${a.id}" target="_blank" rel="noreferrer">${esc(a.data)} ${esc(a.pais)} ${esc(a.formatos.join("+"))}</a> (${a.pontos})`).join(" · ")}</p>` : "";
  return `<section>${cab}
<p><a href="https://musicbrainz.org/release/${e.id}" target="_blank" rel="noreferrer">${esc(e.data)} · ${esc(e.pais)} · ${esc(e.formatos.join("+"))}${e.selo ? ` · ${esc(e.selo)}` : ""}</a> · ${e.pontos} pontos · ${i.total} imagens</p>
<div class="fila"><figure class="ref"><img loading="lazy" src="https://coverartarchive.org/release-group/${d.grupo}/front-250" alt=""><figcaption>a capa do álbum, pra comparar</figcaption></figure>${fig(i.frente, "frente")}${fig(i.verso, "verso")}${fig(i.selos[0], "selo A")}${fig(i.selos[1], "selo B")}${i.dentro.map((x) => fig(x, "dentro")).join("")}</div>${alt}</section>`;
}).join("\n");

writeFileSync(join(AQUI, "folha.html"), `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>As edições originais do Clássico</title>
<style>
body{margin:0;padding:28px 4vw 60px;background:#0e0c0a;color:#ece4d4;font:15px/1.4 system-ui,sans-serif}
h1{margin:0 0 6px;font-size:30px}
.resumo{color:#a89c88;margin:0 0 26px}
section{border-top:1px solid #2c2620;padding:16px 0}
h2{margin:0 0 4px;font-size:19px}
h2 span{font-weight:400;font-size:13px;color:#a89c88}
code{font-size:12px}
p{margin:0 0 8px;font-size:13px;color:#cfc4b2}
a{color:inherit}
.fila{display:flex;gap:10px;flex-wrap:wrap}
figure{margin:0;width:150px}
figure img{display:block;width:150px;height:150px;object-fit:contain;background:#1a1612}
figure.falta div{width:150px;height:150px;background:repeating-linear-gradient(45deg,#1a1612 0 8px,#141110 8px 16px)}
figcaption{font-size:11.5px;color:#a89c88;margin-top:3px}
.sem p{color:#e0876a}
.ref img{outline:2px solid #6f5c40;outline-offset:-2px}
.ref figcaption{color:#efe3c8}
.alt{margin-top:8px;color:#8d8170}
</style></head><body>
<h1>As edições originais do Clássico</h1>
<p class="resumo">${lista.length} discos · ${conta((d) => d.status === "ok")} com imagens · ${conta((d) => d.imagens?.verso)} com verso · ${conta((d) => d.imagens?.selos.length)} com selo de vinil · ${conta((d) => d.imagens?.dentro.length)} com parte de dentro · ${conta((d) => d.status !== "ok")} sem nada (ficam com a capa do Clássico)</p>
${linhas}
</body></html>`);
console.log("folha.html", lista.length, "discos");
