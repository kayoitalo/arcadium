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
  // as de baixo vinham da prensagem japonesa, com a faixa de papel por cima da capa
  "off-the-wall": {
    edicao: "Epic EPC 83468 · Reino Unido, 1979", mbid: "228faa64-76ca-48cd-90fe-d098bb297986",
    frente: "https://coverartarchive.org/release/228faa64-76ca-48cd-90fe-d098bb297986/31843698395-500.jpg",
    verso: "https://coverartarchive.org/release/228faa64-76ca-48cd-90fe-d098bb297986/31843698924-500.jpg",
    selos: [
      "https://coverartarchive.org/release/228faa64-76ca-48cd-90fe-d098bb297986/31843699313-500.jpg",
      "https://coverartarchive.org/release/228faa64-76ca-48cd-90fe-d098bb297986/31843699569-500.jpg",
    ],
    dentro: "https://coverartarchive.org/release/730be8cf-eafc-3267-8f49-668d25b71a94/5889693407-1200.jpg",
  },
  "bad": {
    edicao: "Epic EPC 450290 1 · Europa, 01/09/1987", mbid: "b92f92c7-d45a-4595-b038-0ca40437b512",
    frente: "https://coverartarchive.org/release/60b529f1-f99b-499f-9b3d-e96f9971039e/17067123637-500.jpg",
    verso: "https://coverartarchive.org/release/b92f92c7-d45a-4595-b038-0ca40437b512/16968333198-500.jpg",
    selos: [
      "https://coverartarchive.org/release/b92f92c7-d45a-4595-b038-0ca40437b512/16968334866-500.jpg",
      "https://coverartarchive.org/release/b92f92c7-d45a-4595-b038-0ca40437b512/16968335640-500.jpg",
    ],
    dentro: "https://coverartarchive.org/release/6a6bb9f7-b57c-46a7-9fac-d3238014d95b/28041910857-1200.jpg",
  },
  "faith": {
    edicao: "Epic EPC 460000 1 · Europa, 1987", mbid: "ea90c855-af5b-4d07-a115-f215216c9f19",
    frente: "https://coverartarchive.org/release/7eadba54-6cac-44ff-908a-bd8a99f65e3c/22190751693-500.jpg",
    verso: "https://coverartarchive.org/release/ea90c855-af5b-4d07-a115-f215216c9f19/16834960578-500.jpg",
    selos: [
      "https://coverartarchive.org/release/ea90c855-af5b-4d07-a115-f215216c9f19/16834961337-500.jpg",
      "https://coverartarchive.org/release/ea90c855-af5b-4d07-a115-f215216c9f19/16834961858-500.jpg",
    ],
    dentro: null,
  },
  "justice-for-all": {
    edicao: "Elektra 60812-1 · Estados Unidos, 06/09/1988", mbid: "b0b0e0a7-dcc4-4280-92f3-1890642a758b",
    frente: "https://coverartarchive.org/release/b0b0e0a7-dcc4-4280-92f3-1890642a758b/15676363605-500.jpg",
    verso: "https://coverartarchive.org/release/b0b0e0a7-dcc4-4280-92f3-1890642a758b/15676364175-500.jpg",
    selos: [
      "https://coverartarchive.org/release/b0b0e0a7-dcc4-4280-92f3-1890642a758b/15676364598-500.jpg",
      "https://coverartarchive.org/release/b0b0e0a7-dcc4-4280-92f3-1890642a758b/15676365208-500.jpg",
    ],
    dentro: null,
  },
  "alive-2007": {
    edicao: "Virgin CDVIRX 224 · França, 19/11/2007", mbid: "def847d5-48a6-4bb6-8887-ae4f7f945e6c",
    frente: "https://coverartarchive.org/release/ad93f8d6-7ce1-4660-a2cc-6aad4378759b/7532208008-500.jpg",
    verso: "https://coverartarchive.org/release/def847d5-48a6-4bb6-8887-ae4f7f945e6c/1148925417-500.jpg",
    selos: null,
    dentro: "https://coverartarchive.org/release/8a40f9e2-c341-4cb4-8d87-6849f6f21154/44795812540-1200.jpg",
  },
  "physical-graffiti": {
    edicao: "Swan Song SSK 89400 · Reino Unido, 24/02/1975", mbid: "e3f0f405-d50f-45a4-ba71-795e7333fb56",
    frente: "https://coverartarchive.org/release/e3f0f405-d50f-45a4-ba71-795e7333fb56/21965725878-500.jpg",
    verso: "https://coverartarchive.org/release/e3f0f405-d50f-45a4-ba71-795e7333fb56/21965727414-500.jpg",
    selos: null,
    dentro: null,
  },
  "rush-of-blood": {
    edicao: "Parlophone 540 5042 · Europa, 26/08/2002", mbid: "2b980684-20e1-4b39-82be-7bc6a13fd8ad",
    frente: "https://coverartarchive.org/release/2b980684-20e1-4b39-82be-7bc6a13fd8ad/42994284924-500.jpg",
    verso: "https://coverartarchive.org/release/2b980684-20e1-4b39-82be-7bc6a13fd8ad/27117775038-500.jpg",
    selos: null,
    dentro: "https://coverartarchive.org/release/bfae6df7-3ee2-4031-ac09-8dc63c6ce6ca/7246094941-1200.jpg",
  },
  "settle": {
    edicao: "Cherrytree Records B0018559-02 · Estados Unidos, 11/06/2013", mbid: "b07a17df-0e93-4094-bff5-18bfe16c7c51",
    frente: "https://coverartarchive.org/release/b07a17df-0e93-4094-bff5-18bfe16c7c51/39392063882-500.jpg",
    verso: "https://coverartarchive.org/release/b07a17df-0e93-4094-bff5-18bfe16c7c51/39392064523-500.jpg",
    selos: null,
    dentro: null,
  },
  "sound-of-silver": {
    edicao: "EMI 00946 385114 2 7 · Reino Unido, 12/03/2007", mbid: "21d098df-8327-3503-97e6-22bea515520e",
    frente: "https://coverartarchive.org/release/7461ca27-65e8-4106-a75e-de068dc3a619/38184302649-500.jpg",
    verso: "https://coverartarchive.org/release/21d098df-8327-3503-97e6-22bea515520e/2088457638-500.jpg",
    selos: null,
    dentro: "https://coverartarchive.org/release/7461ca27-65e8-4106-a75e-de068dc3a619/38184319949-1200.jpg",
  },
  "temple-of-shadows": {
    edicao: "Replica Records RPL006 · França, 2004", mbid: "5ea6c973-d935-423c-9f32-f9cd420ca04b",
    frente: "https://coverartarchive.org/release/5ea6c973-d935-423c-9f32-f9cd420ca04b/16206406573-500.jpg",
    verso: "https://coverartarchive.org/release/5ea6c973-d935-423c-9f32-f9cd420ca04b/16206410352-500.jpg",
    selos: null,
    dentro: null,
  },
  "writings-on-the-wall": {
    edicao: "Columbia CK 69870 · Estados Unidos, 28/07/1999", mbid: "7d70177c-93c1-4077-829f-55ef9b9f8aa1",
    frente: "https://coverartarchive.org/release/7d70177c-93c1-4077-829f-55ef9b9f8aa1/31175832782-500.jpg",
    verso: "https://coverartarchive.org/release/7d70177c-93c1-4077-829f-55ef9b9f8aa1/31175834638-500.jpg",
    selos: null,
    dentro: null,
  },
  // a busca tinha trazido outro disco chamado The Beatles
  "the-white-album": {
    edicao: "Apple Records PCS 7067/8 · Reino Unido, 22/11/1968", mbid: "a882c9f9-b920-30ad-8cd0-3ea2d6fedd60",
    frente: "https://coverartarchive.org/release/a882c9f9-b920-30ad-8cd0-3ea2d6fedd60/32954823032-500.jpg",
    verso: "https://coverartarchive.org/release/a882c9f9-b920-30ad-8cd0-3ea2d6fedd60/32954823754-500.jpg",
    selos: [
      "https://coverartarchive.org/release/a882c9f9-b920-30ad-8cd0-3ea2d6fedd60/32954825362-500.jpg",
      "https://coverartarchive.org/release/a882c9f9-b920-30ad-8cd0-3ea2d6fedd60/32954826057-500.jpg",
    ],
    dentro: null,
  },
  "keeper-i": {
    edicao: "Noise International N 0061 · Alemanha, 1987", mbid: "e0de9e40-b606-37c0-a7c9-fa8433df9301",
    frente: "https://coverartarchive.org/release/e0de9e40-b606-37c0-a7c9-fa8433df9301/7853536508-500.jpg", verso: null, selos: null, dentro: null,
  },
  // a edição era a russa, e a busca não achou a de 1958 com a capa certa
  "lady-in-satin": null,
  // "Tá Pra Nóiz", de 2006, e "Funk Brasil Especial", de 1994
  "lado-b": null,
  "funk-brasil": null,
};

/**
 * A edição está certa, mas a frente dela no arquivo não é a capa: é o selo, a foto do vinil,
 * uma edição limitada ou a capa com adesivo. Vale a frente padrão do álbum; o verso sai quando
 * é da mesma foto ou não combina com ela.
 */
const FRENTES_TROCADAS: Readonly<Record<string, Pick<EdicaoOriginal, "frente"> & { verso?: null }>> = {
  "36-chambers": { frente: "https://coverartarchive.org/release/2a059e43-e66c-4d6d-9a4f-dea9a6919061/10112836421-500.jpg", verso: null },
  "harrys-house": { frente: "https://coverartarchive.org/release/24cd3270-127e-4a75-aeee-b1f23c68fcc5/32549295439-500.jpg" },
  "punisher": { frente: "https://coverartarchive.org/release/02ebd58b-2e50-4f02-9191-795d7fdc6295/46859470849-500.jpg", verso: null },
  "madvillainy": { frente: "https://coverartarchive.org/release/b88edf3d-7a88-4d1e-b51b-50022fde5708/28231687719-500.jpg" },
  "fever-to-tell": { frente: "https://coverartarchive.org/release/ce74eeee-8e30-34db-addd-5ea135500e2e/5835206005-500.jpg", verso: null },
  "once": { frente: "https://coverartarchive.org/release/46bd17f7-c1db-3166-b6c2-246e4a7acf22/2124285231-500.jpg" },
  "batida-perfeita": { frente: "https://coverartarchive.org/release/26b1fd09-d548-446f-a4ff-5e3611e7fb90/1436809187-500.jpg", verso: null },
  "white-pony": { frente: "https://coverartarchive.org/release/e6fa784f-2ca4-4993-87ed-3574cdc4af77/29345986803-500.jpg", verso: null },
  "history": { frente: "https://coverartarchive.org/release/c64687d8-edc8-48da-b693-16f3d59d5861/26761460010-500.jpg" },
  "luv-is-rage-2": { frente: "https://coverartarchive.org/release/c2ae9d4e-9f9a-4954-a200-28aa0c427e03/17799614784-500.jpg" },
  "channel-orange": { frente: "https://coverartarchive.org/release/a942130d-bf15-4a5b-9903-a2bd69792e0a/27572658405-500.jpg" },
  "flower-boy": { frente: "https://coverartarchive.org/release/88aba80a-e240-4464-8dad-a32654ba1348/17352753022-500.jpg", verso: null },
};

/** As imagens da edição original do disco, se ele tem alguma: a revisada à mão primeiro, depois a da busca. */
export function edicaoOriginal(albumKey: string): EdicaoOriginal | null {
  if (albumKey in EDICOES_ORIGINAIS) return EDICOES_ORIGINAIS[albumKey];
  const daBusca = EDICOES_DA_BUSCA[albumKey];
  return daBusca ? { ...daBusca, ...FRENTES_TROCADAS[albumKey] } : null;
}

/** O selo do lado que toca: o A na primeira metade do disco, o B na segunda. */
export function seloDoLado(edicao: EdicaoOriginal | null, faixa: number, faixas: number): string | null {
  const selos = edicao?.selos;
  if (!selos?.length) return null;
  const lado = faixa >= Math.ceil(faixas / 2) ? 1 : 0;
  return selos[Math.min(lado, selos.length - 1)];
}
