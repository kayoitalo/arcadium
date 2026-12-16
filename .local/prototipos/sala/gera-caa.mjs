// Baixa as imagens reais dos discos do protótipo (as que faltarem em assets/caa) e embute num módulo,
// pra página sair num arquivo só. As imagens não vão pro git: este script busca de novo.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";

const CAA = "https://coverartarchive.org/release";
const DS = `${CAA}/b84ee12a-09ef-421b-82de-0441a926375b`; // Dark Side, Harvest SHVL 804, Reino Unido, 24/03/1973
const KB = `${CAA}/79ed3ff2-1b33-3245-8755-947554bc8b3d`; // Kind of Blue, Columbia CL 1355, EUA, 17/08/1959
const FONTES = {
  "ds-frente.jpg": `${DS}/1611507818-500.jpg`,
  "ds-verso.jpg": `${DS}/13536418798-500.jpg`,
  "ds-selo-a.jpg": `${DS}/13536422691-500.jpg`,
  "ds-selo-b.jpg": `${DS}/13536423081-500.jpg`,
  "ds-dentro.jpg": `${DS}/29539701927-1200.jpg`,
  "kb-frente.jpg": `${KB}/44931593375-500.jpg`,
  "kb-verso.jpg": `${KB}/44931593722-500.jpg`,
  "kb-selo-a.jpg": `${KB}/44931594238-500.jpg`,
  "kb-selo-b.jpg": `${KB}/44931594538-500.jpg`,
  // Acabou Chorare: o vinil original não está no Cover Art Archive; é a capa que o Clássico usa (iTunes)
  "ac-frente.jpg": "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/81/f0/78/81f0780b-c2d5-52bd-d80e-0c429eeebc36/196873466569.jpg/600x600bb.jpg",
};
mkdirSync("assets/caa", { recursive: true });
for (const [nome, url] of Object.entries(FONTES)) {
  if (existsSync(`assets/caa/${nome}`)) continue;
  const r = await fetch(url, { headers: { "User-Agent": "ArcadiumPrototype/0.1 ( prototype )" } });
  if (!r.ok) throw new Error(`${nome}: HTTP ${r.status}`);
  writeFileSync(`assets/caa/${nome}`, Buffer.from(await r.arrayBuffer()));
  console.log("baixou", nome);
}

const img = (f) => `data:image/jpeg;base64,${readFileSync(`assets/caa/${f}`).toString("base64")}`;
const saida = {
  "dark-side": { edicao: "Harvest SHVL 804 · Reino Unido, 24/03/1973", mbid: "b84ee12a-09ef-421b-82de-0441a926375b",
    frente: img("ds-frente.jpg"), verso: img("ds-verso.jpg"), selos: [img("ds-selo-a.jpg"), img("ds-selo-b.jpg")], dentro: img("ds-dentro.jpg") },
  "kind-of-blue": { edicao: "Columbia CL 1355 · Estados Unidos, 17/08/1959", mbid: "79ed3ff2-1b33-3245-8755-947554bc8b3d",
    frente: img("kb-frente.jpg"), verso: img("kb-verso.jpg"), selos: [img("kb-selo-a.jpg"), img("kb-selo-b.jpg")], dentro: null },
  "acabou-chorare": { fonte: "classico", edicao: "a capa que o Clássico já usa", frente: img("ac-frente.jpg"), verso: null, selos: null, dentro: null },
};
writeFileSync("src/shared/caa.js", `// Gerado por gera-caa.mjs: imagens do Cover Art Archive (coverartarchive.org) e, sem elas, a capa do Clássico.\nexport const CAA = ${JSON.stringify(saida)};\n`);
console.log("caa.js", Math.round(readFileSync("src/shared/caa.js").length / 1024), "KB");
