// Empacota cada protótipo numa página só: React + framer-motion + o código, CSS e JS inline.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

// o rolldown vem do node_modules do repo (o pnpm guarda em .pnpm/rolldown@versão); sobe as pastas até achar
function achaRolldown() {
  for (let d = resolve("."); ; d = dirname(d)) {
    const pnpm = join(d, "node_modules", ".pnpm");
    if (existsSync(pnpm)) {
      const v = readdirSync(pnpm).filter((n) => /^rolldown@\d/.test(n)).sort().pop();
      if (v) return join(pnpm, v, "node_modules", "rolldown", "dist", "index.mjs");
    }
    if (dirname(d) === d) throw new Error("rolldown não encontrado: rode pnpm install na raiz do repo");
  }
}
const { rolldown } = await import(pathToFileURL(achaRolldown()).href);

const paginas = {
  classico: { titulo: "O Clássico reformulado", busca: "Protótipo da primeira página do jornal O Clássico reformulada: a capa do disco ganha frente, verso e vinil que sai girando quando toca, um visor editorial no lugar do player verde, boletim das faixas clicável e o cartão do mês que vira e mostra a tabela do mês. Três versões, da fiel à prova de prelo, e uma mesa de ajuste no canto.", css: ["src/shared/kit.css", "src/classico/classico.css"] },
  sala: { titulo: "Sala de Escuta e Estante", busca: "Protótipo da Sala de Escuta, uma mesa de audição escura onde a capa toca no centro com o vinil girando, as notas do encarte acompanham a faixa e um caderno de crítica fica embaixo, e da Estante, prateleiras de lombadas que se reorganizam por ano, cor, nota ou coleção e soltam o disco pra frente ao clicar.", css: ["src/shared/kit.css", "src/sala/sala.css"] },
};
const so = process.argv[2];
for (const [nome, p] of Object.entries(paginas)) {
  if (so && so !== nome) continue;
  const b = await rolldown({
    input: `src/${nome}/main.jsx`,
    platform: "browser",
    transform: { jsx: { runtime: "automatic" }, define: { "process.env.NODE_ENV": '"production"' } },
    logLevel: "warn",
  });
  const { output } = await b.generate({ format: "iife", minify: true });
  const js = output[0].code.replace(/<\/script/gi, "<\\/script");
  const css = p.css.map((f) => readFileSync(f, "utf8")).join("\n");
  const extra = process.env.SALA_URL ? `<script>window.SALA_URL=${JSON.stringify(process.env.SALA_URL)}</script>` : "";
  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${p.titulo}</title>
<meta name="claude:search" content="${p.busca}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,100..900&display=swap" rel="stylesheet">
<style>${css}</style>
</head>
<body>
<div id="app"><p style="padding:40px;color:#928c82">abrindo…</p></div>
${extra}<script>${js}</script>
</body>
</html>`;
  mkdirSync(`dist/${nome}`, { recursive: true });
  writeFileSync(`dist/${nome}/index.html`, html);
  console.log(nome, (html.length / 1024).toFixed(0) + " KB");
}
