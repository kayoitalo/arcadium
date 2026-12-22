import { CLASSICS, GENRE_LABEL, type AlbumGenre } from "./catalog";

/**
 * O guia de entrada do Clássico, pra quem chega por convite e não quer surfar
 * todo estilo: cada caderno com uma linha do que ele é e alguns artistas que
 * estão nele. A ordem do guia é a sugestão de por onde entrar: do que mais
 * gente já conhece de ouvido ao que pede mais paciência ou gosto formado; a
 * primeira volta da fila segue ela. Escrito à mão, sem IA.
 */
export const ORDEM_DO_GUIA: readonly AlbumGenre[] = ["pop", "soul", "rock", "brasil", "rap", "eletronica", "folk", "jazz", "mundo", "metal"];

const LINHA: Record<AlbumGenre, string> = {
  pop: "Refrão que gruda e produção caprichada. A porta mais larga: dá pra entrar sem saber nada.",
  soul: "Voz, groove e banda tocando junto. É a raiz de quase tudo que veio depois.",
  rock: "Guitarra, baixo e bateria, dos Beatles ao Radiohead. O caderno maior, com disco pra todo humor.",
  brasil: "MPB, samba, tropicália, rock nacional e pagode. Muita coisa tu já conhece de ouvido.",
  rap: "Batida e palavra, de Nova York ao Capão Redondo. Ouvir prestando atenção na letra muda o disco.",
  eletronica: "Do house ao trip-hop, feito pra pista ou pro fone. Bom pra ouvir trabalhando.",
  folk: "Violão, voz e letra no centro. Discos calmos que pedem silêncio em volta.",
  jazz: "Improviso e conversa entre os músicos. Faixas longas: vale ouvir sem pressa.",
  mundo: "Reggae, son cubano, afrobeat e o que não cabe nos outros cadernos.",
  metal: "Peso, velocidade e volume. Se não é tua praia, deixa por último ou deixa de fora.",
};

/**
 * Uma ideia do clima do caderno, com quem está na estante dele. Não promete
 * ordem: ninguém daqui está entre os três primeiros discos do caderno, que são
 * os que o leitor vai receber logo.
 */
const REFERENCIAS: Record<AlbumGenre, string[]> = {
  pop: ["Madonna", "Whitney Houston", "Taylor Swift"],
  soul: ["Nina Simone", "Sade", "The Weeknd"],
  rock: ["David Bowie", "Nirvana", "Arctic Monkeys"],
  brasil: ["Gilberto Gil", "Legião Urbana", "Zeca Pagodinho"],
  rap: ["Kendrick Lamar", "Eminem", "Emicida"],
  eletronica: ["Kraftwerk", "Massive Attack", "The Prodigy"],
  folk: ["Nick Drake", "Johnny Cash", "Simon & Garfunkel"],
  jazz: ["Herbie Hancock", "Billie Holiday", "Charles Mingus"],
  mundo: ["Mulatu Astatke", "Manu Chao", "Bad Bunny"],
  metal: ["Metallica", "Iron Maiden", "Sepultura"],
};

/** A dica de por onde começar, pra quem marcou poucos cadernos ou nenhum. */
export const PORTA = "Na dúvida, começa pelos três primeiros (pop, soul e rock) e vai abrindo cadernos quando der vontade.";

export interface CadernoDoGuia {
  genre: AlbumGenre;
  /** A posição na ordem sugerida, a partir de 1. */
  ordem: number;
  label: string;
  linha: string;
  discos: number;
  /** Artistas que estão no caderno, pra dar uma ideia do que é. */
  referencias: string[];
}

export function guia(): CadernoDoGuia[] {
  return ORDEM_DO_GUIA.map((genre, i) => ({
    genre, ordem: i + 1, label: GENRE_LABEL[genre], linha: LINHA[genre],
    discos: CLASSICS.filter((album) => album.genre === genre).length, referencias: REFERENCIAS[genre],
  }));
}

/** Os cadernos escolhidos, sem repetição, sem o que não existe, na ordem do guia. */
export function cadernosValidos(values: readonly unknown[]): AlbumGenre[] {
  return ORDEM_DO_GUIA.filter((genre) => values.includes(genre));
}
