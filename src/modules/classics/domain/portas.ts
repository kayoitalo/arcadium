import { editionlessTitle, recordingText } from "@/lib/music/recording-match";
import { CLASSICS, type ClassicAlbum } from "./catalog";
import { FICHAS_DA_BUSCA, PORTAS_DA_BUSCA } from "./portas.busca";

/*
 * As portas de cada disco: de onde veio um trecho, quem usou um pedaço dele,
 * quem regravou. E a ficha técnica: quem produziu, quem gravou, onde e quem
 * tocou. Tudo saiu de uma coleta única no MusicBrainz, com o disco e a capa
 * pelo ListenBrainz; o arquivo gerado mora no portas.busca.ts e as correções
 * à mão ficam aqui e passam por cima.
 */

/** "trecho": o disco usou um pedaço da outra; "usou": a outra usou um pedaço do disco; "regravou": outra pessoa gravou a mesma música depois; "antes": já tinha gravado; "mesmo": saiu do mesmo pedaço de uma terceira; "parecida": soa igual sem ter pedaço nem regravação; "mesa": o mesmo produtor. */
export type TipoDePorta = "trecho" | "usou" | "regravou" | "antes" | "mesmo" | "parecida" | "mesa";

export interface Porta {
  /** A gravação no MusicBrainz, ou "mesa-" com a chave do outro disco: não muda quando a lista é refeita. */
  id: string;
  tipo: TipoDePorta;
  /** A faixa do disco de onde ela sai; nula quando quem liga os dois é uma pessoa. */
  faixa: string | null;
  /** Quem liga os dois discos, quando não é uma faixa. */
  quem?: string;
  titulo: string; artista: string; disco: string | null; ano: number | null; capa: string | null;
}

export interface Ficha {
  producao: string[]; gravacao: string[]; mixagem: string[]; estudios: string[];
  musicos: Array<{ nome: string; toca: string }>;
}

const CAA = "https://coverartarchive.org/release";

/** Os discos conferidos à mão: valem no lugar da coleta inteira daquele disco. */
const PORTAS_A_MAO: Readonly<Record<string, Porta[]>> = {
  dummy: [
    { id: "ikes-rap-ii", tipo: "trecho", faixa: "Glory Box", titulo: "Ike’s Rap II", artista: "Isaac Hayes", disco: "Black Moses", ano: 1971, capa: `${CAA}/bab9db00-6fb4-4916-9fdb-3f750e66eb77/30426968276-500.jpg` },
    { id: "danube-incident", tipo: "trecho", faixa: "Sour Times", titulo: "Danube Incident", artista: "Lalo Schifrin", disco: "More Mission: Impossible", ano: 1969, capa: `${CAA}/ec7b0d79-bb69-453e-843e-5e9cecba5304/42870079883-500.jpg` },
    { id: "hell-is-round-the-corner", tipo: "mesmo", faixa: "Glory Box", titulo: "Hell Is Round the Corner", artista: "Tricky", disco: "Maxinquaye", ano: 1995, capa: `${CAA}/849315e1-c3ee-4c1b-955a-a53a1a009e63/40597098441-500.jpg` },
    { id: "elegant-people", tipo: "trecho", faixa: "Strangers", titulo: "Elegant People", artista: "Weather Report", disco: "Black Market", ano: 1976, capa: `${CAA}/872f474a-e58e-4bae-ac51-89faaec80036/14739703412-500.jpg` },
    { id: "magic-mountain", tipo: "trecho", faixa: "Wandering Star", titulo: "Magic Mountain", artista: "Eric Burdon & War", disco: "Love Is All Around", ano: 1976, capa: `${CAA}/1feed92e-0927-41c4-82a0-6002a8f832df/20017795259-500.jpg` },
  ],
  "africa-brasil": [
    { id: "umbabarauma", tipo: "regravou", faixa: "Ponta de Lança Africano (Umbabarauma)", titulo: "Umbabarauma", artista: "Soulfly", disco: "Soulfly", ano: 1998, capa: `${CAA}/7176197b-30b2-43e7-8948-d36c3ffe93a5/1211720679-500.jpg` },
    { id: "da-ya-think", tipo: "parecida", faixa: "Taj Mahal", titulo: "Da Ya Think I’m Sexy?", artista: "Rod Stewart", disco: "Blondes Have More Fun", ano: 1978, capa: `${CAA}/6a1ac41b-1a81-475f-883d-d3e966f2157a/12142632332-500.jpg` },
    { id: "taj-mahal-1972", tipo: "antes", faixa: "Taj Mahal", titulo: "Taj Mahal", artista: "Jorge Ben", disco: "Ben", ano: 1972, capa: `${CAA}/de70d8bf-5fdd-4fff-a21e-1477bde67ee3/46784513161-500.jpg` },
    { id: "hermes-1974", tipo: "antes", faixa: "Hermes Trismegisto Escreveu", titulo: "Hermes Trismegisto e Sua Celeste Tábua de Esmeralda", artista: "Jorge Ben", disco: "A Tábua de Esmeralda", ano: 1974, capa: `${CAA}/4c139edd-5b39-409c-a28a-aa077aa2f078/1276260096-500.jpg` },
  ],
};
const FICHAS_A_MAO: Readonly<Record<string, Ficha>> = {
  dummy: { producao: ["Portishead", "Adrian Utley"], gravacao: ["Dave McDonald"], mixagem: [], estudios: ["State of Art", "Coach House"],
    musicos: [{ nome: "Beth Gibbons", toca: "voz" }, { nome: "Geoff Barrow", toca: "programação e teclados" }, { nome: "Adrian Utley", toca: "guitarra e baixo" }, { nome: "Clive Deamer", toca: "bateria" }, { nome: "Neil Solman", toca: "piano e órgão" }, { nome: "Gary Baldwin", toca: "órgão" }] },
  "africa-brasil": { producao: ["Marco Mazzola"], gravacao: [], mixagem: [], estudios: [], musicos: [{ nome: "Jorge Ben", toca: "voz e guitarra" }] },
};

export const fichaDe = (albumKey: string): Ficha | null => FICHAS_A_MAO[albumKey] ?? FICHAS_DA_BUSCA[albumKey] ?? null;
const guardadas = (albumKey: string): Porta[] => PORTAS_A_MAO[albumKey] ?? (PORTAS_DA_BUSCA[albumKey] ?? []).map(([id, tipo, faixa, titulo, artista, disco, ano, capa]) =>
  ({ id, tipo, faixa, titulo, artista, disco, ano, capa: capa && `${CAA}/${capa}-500.jpg` }));

/** A capa de uma porta guardada na coleção, pelo id que foi pra lá ("disco:porta"). */
export function capaDaPorta(id: string): string | null {
  const corte = id.indexOf(":");
  return corte > 0 ? guardadas(id.slice(0, corte)).find((porta) => porta.id === id.slice(corte + 1))?.capa ?? null : null;
}

const titulo = (text: string) => recordingText(editionlessTitle(text));
const porTitulo = new Map<string, ClassicAlbum[]>();
for (const album of CLASSICS) porTitulo.set(titulo(album.title), [...(porTitulo.get(titulo(album.title)) ?? []), album]);
/** O disco do catálogo do outro lado da porta, se for um. */
export function classicoDaPorta(porta: Pick<Porta, "disco" | "artista">): ClassicAlbum | null {
  if (!porta.disco) return null;
  const artista = recordingText(porta.artista);
  return porTitulo.get(titulo(porta.disco))?.find((album) => { const dono = recordingText(album.artist); return dono.includes(artista) || artista.includes(dono); }) ?? null;
}

/** Quantas portas um disco mostra, e de quantas uma faixa só pode ser dona. */
const MAX_PORTAS = 7, MAX_POR_FAIXA = 2;

/**
 * As portas que dá pra abrir a partir de um disco. A que daria num disco da
 * fila que ainda não saiu fica de fora: a fila é surpresa. No fim entra uma
 * pela mesma mesa: outro disco que já saiu, do mesmo produtor.
 */
export function portasAbertas(albumKey: string, saiu: ReadonlySet<string>): Array<Porta & { naEstante: string | null }> {
  const abertas: Array<Porta & { naEstante: string | null }> = [], porFaixa = new Map<string, number>();
  for (const porta of guardadas(albumKey)) {
    const outro = classicoDaPorta(porta), dela = porFaixa.get(porta.faixa ?? "") ?? 0;
    if (abertas.length >= MAX_PORTAS - 1 || dela >= MAX_POR_FAIXA || outro?.key === albumKey || (outro && !saiu.has(outro.key))) continue;
    porFaixa.set(porta.faixa ?? "", dela + 1);
    abertas.push({ ...porta, naEstante: outro?.key ?? null });
  }
  const mesas = new Set(fichaDe(albumKey)?.producao ?? []), dono = CLASSICS.find((album) => album.key === albumKey)?.artist;
  const irmao = mesas.size ? CLASSICS.find((album) => album.key !== albumKey && album.artist !== dono && saiu.has(album.key) && fichaDe(album.key)?.producao.some((nome) => mesas.has(nome) && nome !== dono)) : undefined;
  if (irmao) abertas.push({ id: `mesa-${irmao.key}`, tipo: "mesa", faixa: null, quem: fichaDe(irmao.key)!.producao.find((nome) => mesas.has(nome) && nome !== dono), titulo: irmao.title, artista: irmao.artist, disco: irmao.title, ano: irmao.year, capa: null, naEstante: irmao.key });
  return abertas;
}
