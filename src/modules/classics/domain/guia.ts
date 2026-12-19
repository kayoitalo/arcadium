import { CLASSICS, GENRE_LABEL, type AlbumGenre } from "./catalog";

/**
 * O guia de entrada do Clássico, pra quem chega por convite e não quer surfar
 * todo estilo: cada caderno com uma linha do que ele é e os primeiros discos
 * que saem nele, na ordem da estante. A ordem do guia é a sugestão de por
 * onde entrar: do que mais gente já conhece de ouvido ao que pede mais
 * paciência ou gosto formado. Escrito à mão, sem IA.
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

/** A dica de por onde começar, pra quem marcou poucos cadernos ou nenhum. */
export const PORTA = "Na dúvida, começa pelos três primeiros (pop, soul e rock) e vai abrindo cadernos quando der vontade.";

export interface CadernoDoGuia {
  genre: AlbumGenre;
  /** A posição na ordem sugerida, a partir de 1. */
  ordem: number;
  label: string;
  linha: string;
  discos: number;
  /** Os primeiros discos que saem neste caderno, na ordem em que saem. */
  primeiros: Array<{ key: string; title: string; artist: string; year: number }>;
}

export function guia(): CadernoDoGuia[] {
  return ORDEM_DO_GUIA.map((genre, i) => {
    const doCaderno = CLASSICS.filter((album) => album.genre === genre);
    return {
      genre, ordem: i + 1, label: GENRE_LABEL[genre], linha: LINHA[genre], discos: doCaderno.length,
      primeiros: doCaderno.slice(0, 3).map(({ key, title, artist, year }) => ({ key, title, artist, year })),
    };
  });
}

/** Os cadernos escolhidos, sem repetição, sem o que não existe, na ordem do guia. */
export function cadernosValidos(values: readonly unknown[]): AlbumGenre[] {
  return ORDEM_DO_GUIA.filter((genre) => values.includes(genre));
}
