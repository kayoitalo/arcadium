/*
 * As imagens da edição original de cada disco, no Cover Art Archive: a frente,
 * o verso, o selo do vinil (lado A e B) e a parte de dentro da capa dupla.
 * Cada peça tem uma ordem de fontes: o Cover Art Archive, na edição original;
 * sem ela, a capa que o Clássico já usa (a do iTunes, só pra frente); sem
 * nenhuma, o desenhado. As imagens não ficam no nosso servidor: o app pede
 * pelo /api/cover, que aceita o Cover Art Archive e o archive.org.
 *
 * Os discos que estão aqui passaram pela folha de contato à mão; o resto vem
 * da busca em .local/prototipos/sala/edicoes, revisada na folha e passada pro
 * edicoes-originais.busca.ts pelo catalogo.mjs. O que está aqui passa por cima.
 */
import { EDICOES_DA_BUSCA } from "./edicoes-originais.busca";

/** As peças de um disco na edição original. */
export interface EdicaoOriginal {
  /** A edição: selo, número, país e data, como a folha de contato mostra. */
  edicao: string;
  /** O lançamento no MusicBrainz. */
  mbid: string;
  frente: string | null;
  verso: string | null;
  /** O selo do vinil, lado A e lado B (só de edição em vinil: selo de CD não serve). */
  selos: string[] | null;
  /**
   * A parte de dentro da capa dupla, ou as páginas do meio do encarte de CD: aberta, as duas
   * metades numa imagem só; com `dentroDir`, só a metade da esquerda.
   */
  dentro: string | null;
  /** A metade da direita, quando a parte de dentro veio em duas fotos. */
  dentroDir?: string | null;
}

const CAA = "https://coverartarchive.org/release";

const GG = `${CAA}/3dbe8250-a4e4-4bc4-a32c-db0e3a88375d`;
const FL = `${CAA}/b3d3f70c-5a87-4a5d-9d74-8aa0fa5a4a4b`;
const ST = `${CAA}/e767460a-4c71-4563-8ac4-22a6f0f4d2fe`;
const NX = `${CAA}/c9c2d70d-b1cc-492f-8b1c-4d4dd43b61e0`;
const DS = `${CAA}/b84ee12a-09ef-421b-82de-0441a926375b`;
const KB = `${CAA}/79ed3ff2-1b33-3245-8755-947554bc8b3d`;

/** `null`: a busca trouxe outro disco e o certo não tem imagem no arquivo; vale a capa do Clássico. */
export const EDICOES_ORIGINAIS: Readonly<Record<string, EdicaoOriginal | null>> = {
  "dark-side": {
    edicao: "Harvest SHVL 804 · Reino Unido, 24/03/1973", mbid: "b84ee12a-09ef-421b-82de-0441a926375b",
    frente: `${DS}/1611507818-500.jpg`, verso: `${DS}/13536418798-500.jpg`,
    selos: [`${DS}/13536422691-500.jpg`, `${DS}/13536423081-500.jpg`], dentro: `${DS}/29539701927-1200.jpg`,
  },
  "kind-of-blue": {
    edicao: "Columbia CL 1355 · Estados Unidos, 17/08/1959", mbid: "79ed3ff2-1b33-3245-8755-947554bc8b3d",
    frente: `${KB}/44931593375-500.jpg`, verso: `${KB}/44931593722-500.jpg`,
    selos: [`${KB}/44931594238-500.jpg`, `${KB}/44931594538-500.jpg`], dentro: null,
  },
  // a busca tinha trazido o Getz/Gilberto #2, de 1966
  "getz-gilberto": {
    edicao: "Verve V6-8545 · Estados Unidos, 03/1964", mbid: "3dbe8250-a4e4-4bc4-a32c-db0e3a88375d",
    frente: `${GG}/3742799884-500.jpg`, verso: `${GG}/3742804245-500.jpg`, selos: [`${GG}/3742812466-500.jpg`],
    dentro: `${GG}/3742806057-1200.jpg`, dentroDir: `${GG}/3742809986-1200.jpg`,
  },
  // o disco de remixes, de 2023. No vinil duplo, os selos são o do lado A e o do lado C
  "fat-of-the-land": {
    edicao: "XL Recordings XLLP 121 · Reino Unido, 30/06/1997", mbid: "b3d3f70c-5a87-4a5d-9d74-8aa0fa5a4a4b",
    frente: `${FL}/34015211522-500.jpg`, verso: `${FL}/34015211863-500.jpg`,
    selos: [`${FL}/34015212139-500.jpg`, `${FL}/34015212755-500.jpg`], dentro: null,
  },
  // o ao vivo, de 2004
  "sign-o-the-times": {
    edicao: "Paisley Park 92 5577-1 · Itália, 30/03/1987", mbid: "e767460a-4c71-4563-8ac4-22a6f0f4d2fe",
    frente: `${ST}/44545492384-500.jpg`, verso: `${ST}/44545492405-500.jpg`,
    selos: [`${ST}/44545492420-500.jpg`, `${ST}/44545492452-500.jpg`], dentro: null,
  },
  // o Multishow ao vivo, de 2011
  "nx-zero": {
    edicao: "Universal Music 00602517055315 · Brasil, 2006", mbid: "c9c2d70d-b1cc-492f-8b1c-4d4dd43b61e0",
    frente: `${NX}/18447658879-500.jpg`, verso: null, selos: null, dentro: null,
  },
  // "Tá Pra Nóiz", de 2006, e "Funk Brasil Especial", de 1994
  "lado-b": null,
  "funk-brasil": null,
};

/** As imagens da edição original do disco, se ele tem alguma: a revisada à mão primeiro, depois a da busca. */
export function edicaoOriginal(albumKey: string): EdicaoOriginal | null {
  return albumKey in EDICOES_ORIGINAIS ? EDICOES_ORIGINAIS[albumKey] : EDICOES_DA_BUSCA[albumKey] ?? null;
}

/** O selo do lado que toca: o A na primeira metade do disco, o B na segunda. */
export function seloDoLado(edicao: EdicaoOriginal | null, faixa: number, faixas: number): string | null {
  const selos = edicao?.selos;
  if (!selos?.length) return null;
  const lado = faixa >= Math.ceil(faixas / 2) ? 1 : 0;
  return selos[Math.min(lado, selos.length - 1)];
}
