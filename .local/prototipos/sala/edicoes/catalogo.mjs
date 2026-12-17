// Passa a busca revisada pro catálogo: lê edicoes.json e grava
// src/modules/classics/domain/edicoes-originais.busca.ts, que o app lê.
//
//   node edicoes/catalogo.mjs
//
// A revisão da folha de contato entra por edicoes/revisao.json (opcional):
//   { "fora": ["key", ...] }   os discos em que a busca errou a edição: ficam com a capa do Clássico
//   { "dentro": { "key": ["id"] | ["idEsq", "idDir"] | [] } }   a parte de dentro escolhida no revisa.mjs
//     entre as candidatas do dentro.mjs: uma foto aberta, ou duas metades; [] é "nenhuma serve"
// O que precisa de troca fina (outra imagem, outra edição) vai à mão no
// edicoes-originais.ts, que passa por cima do que vem daqui.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, "..", "..", "..", "..");
const SAIDA = join(RAIZ, "src/modules/classics/domain/edicoes-originais.busca.ts");
const dados = JSON.parse(readFileSync(join(AQUI, "edicoes.json"), "utf8"));
const revisao = existsSync(join(AQUI, "revisao.json")) ? JSON.parse(readFileSync(join(AQUI, "revisao.json"), "utf8")) : {};
const fora = new Set(revisao.fora ?? []);
const escolhidas = revisao.dentro ?? {};

const PAISES = {
  US: "Estados Unidos", GB: "Reino Unido", BR: "Brasil", JP: "Japão", DE: "Alemanha", FR: "França", IT: "Itália", NL: "Holanda", CA: "Canadá",
  JM: "Jamaica", AU: "Austrália", ES: "Espanha", SE: "Suécia", AR: "Argentina", MX: "México", PT: "Portugal", BE: "Bélgica", IE: "Irlanda",
  NZ: "Nova Zelândia", ZA: "África do Sul", NG: "Nigéria", GH: "Gana", CU: "Cuba", NO: "Noruega", DK: "Dinamarca", FI: "Finlândia",
  AT: "Áustria", CH: "Suíça", IS: "Islândia", KR: "Coreia do Sul", XE: "Europa", XW: "mundo",
};
const data = (d) => {
  if (!d) return null;
  const [a, m, dia] = d.split("-");
  return dia ? `${dia}/${m}/${a}` : m ? `${m}/${a}` : a;
};
// o /api/cover só busca https
const https = (u) => (u ? u.replace(/^http:\/\//, "https://") : null);
const t500 = (i) => https(i?.t500);

const saida = {};
let n = 0, nDentro = 0;
for (const d of Object.values(dados).sort((x, y) => x.key.localeCompare(y.key))) {
  if (d.status !== "ok" || fora.has(d.key)) continue;
  const e = d.edicao, i = d.imagens;
  const onde = [PAISES[e.pais] ?? e.pais, data(e.data)].filter(Boolean).join(", ");
  const selos = (i.selos ?? []).slice(0, 2).map(t500).filter(Boolean);
  // a parte de dentro aberta, as duas metades numa imagem: a maior que a busca achou
  // ou a que a revisão escolheu entre as candidatas, em uma foto ou em duas metades
  const grande = (x) => https(x?.t1200 ?? x?.t500);
  const pegas = (escolhidas[d.key] ?? []).map((id) => (d.candidatas ?? []).find((c) => c.id === id)).filter(Boolean);
  const dentro = i.dentro?.length ? grande(i.dentro[0]) : pegas.length ? grande(pegas[0]) : null;
  const dentroDir = !i.dentro?.length && pegas.length === 2 ? grande(pegas[1]) : null;
  if (pegas.length) nDentro++;
  saida[d.key] = {
    // com várias gravadoras e números, vale o primeiro: é o que está no selo do disco
    edicao: [e.selo?.split(", ")[0], onde].filter(Boolean).join(" · ") || d.titulo,
    mbid: e.id,
    frente: t500(i.frente), verso: t500(i.verso),
    selos: selos.length ? selos : null, dentro, ...(dentroDir ? { dentroDir } : {}),
  };
  n++;
}

writeFileSync(SAIDA, `// Gerado por .local/prototipos/sala/edicoes/catalogo.mjs a partir da busca revisada (edicoes.json).
// Não editar à mão: a troca fina vai no edicoes-originais.ts, que passa por cima daqui.
import type { EdicaoOriginal } from "./edicoes-originais";

export const EDICOES_DA_BUSCA: Readonly<Record<string, EdicaoOriginal>> = ${JSON.stringify(saida, null, 2)};
`);
console.log(`${n} discos com imagens da edição original → ${SAIDA.slice(RAIZ.length + 1)}${fora.size ? ` (${fora.size} fora, pela revisão)` : ""}${nDentro ? `, ${nDentro} com a parte de dentro escolhida na revisão` : ""}`);
