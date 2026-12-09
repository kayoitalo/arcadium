/**
 * A estante da jornada dos clássicos: discos que mudaram alguma coisa, um
 * por dia, ouvidos do começo ao fim. A lista é curada à mão; a edição, a
 * ordem e a duração das faixas vêm do catálogo da Apple no dia.
 *
 * `tracks` é o tamanho da edição original: com ele a busca prefere a edição
 * certa à deluxe, e uma edição com faixas-bônus no fim é cortada ali.
 * `why` é uma linha nossa, sem IA, que segura a página quando o Gemini não
 * escreve a matéria.
 */

export const CLASSIC_GENRES = ["mistura", "rock", "pop", "rap", "eletronica", "brasil"] as const;
export type ClassicGenre = (typeof CLASSIC_GENRES)[number];
export type AlbumGenre = Exclude<ClassicGenre, "mistura">;

export const GENRE_LABEL: Record<ClassicGenre, string> = {
  mistura: "mistura", rock: "rock", pop: "pop", rap: "rap", eletronica: "eletrônica", brasil: "brasil",
};

export interface ClassicAlbum {
  key: string;
  artist: string;
  title: string;
  year: number;
  genre: AlbumGenre;
  tracks: number;
  why: string;
}

const a = (key: string, artist: string, title: string, year: number, genre: AlbumGenre, tracks: number, why: string): ClassicAlbum =>
  ({ key, artist, title, year, genre, tracks, why });

/** A ordem importa: na mistura, o próximo disco é o primeiro da lista que ainda não saiu e não repete o caderno de ontem. */
export const CLASSICS: ClassicAlbum[] = [
  a("thriller", "Michael Jackson", "Thriller", 1982, "pop", 9, "O disco mais vendido da história, com Quincy Jones na produção. Sete das nove faixas viraram single."),
  a("dark-side", "Pink Floyd", "The Dark Side of the Moon", 1973, "rock", 10, "Um disco pensado como peça única, de batimento a batimento. Ficou anos e anos na parada da Billboard."),
  a("clube", "Milton Nascimento & Lô Borges", "Clube da Esquina", 1972, "brasil", 21, "A turma de Belo Horizonte misturando Beatles, toada mineira e jazz num disco duplo."),
  a("illmatic", "Nas", "Illmatic", 1994, "rap", 10, "Dez faixas, quarenta minutos, e a régua da escrita no rap de Nova York subiu."),
  a("discovery", "Daft Punk", "Discovery", 2001, "eletronica", 14, "O house francês encontrando o disco dos anos 70 e o pop de rádio, com samples virando melodia."),
  a("rumours", "Fleetwood Mac", "Rumours", 1977, "rock", 11, "Gravado enquanto os casais da banda se separavam, e as músicas falam disso sem disfarce."),
  a("back-to-black", "Amy Winehouse", "Back to Black", 2006, "pop", 11, "Soul dos anos 60 com a voz e as letras dela. Mark Ronson e Salaam Remi na produção."),
  a("acabou-chorare", "Novos Baianos", "Acabou Chorare", 1972, "brasil", 10, "Rock, samba e choro na mesma roda, com a influência de João Gilberto, que andava com a turma."),
  a("miseducation", "Lauryn Hill", "The Miseducation of Lauryn Hill", 1998, "rap", 16, "Rap, soul e reggae no mesmo fôlego. Levou o Grammy de álbum do ano."),
  a("dirt", "Alice in Chains", "Dirt", 1992, "rock", 13, "O lado mais pesado e escuro de Seattle, com as vozes de Layne Staley e Jerry Cantrell juntas."),
  a("mezzanine", "Massive Attack", "Mezzanine", 1998, "eletronica", 11, "Trip-hop de Bristol ficando mais sombrio, com a voz de Elizabeth Fraser em Teardrop."),
  a("bad", "Michael Jackson", "Bad", 1987, "pop", 11, "A volta depois de Thriller, de novo com Quincy Jones. Cinco singles chegaram ao topo da Billboard."),
  a("transa", "Caetano Veloso", "Transa", 1972, "brasil", 7, "Gravado no exílio em Londres, com inglês, português e reggae na mesma faixa."),
  a("ready-to-die", "The Notorious B.I.G.", "Ready to Die", 1994, "rap", 17, "A estreia de Biggie: a vida no Brooklyn contada do nascimento, na abertura, até a última faixa."),
  a("ten", "Pearl Jam", "Ten", 1991, "rock", 11, "A estreia do Pearl Jam, com Eddie Vedder cantando histórias que não são dele."),
  a("ram", "Paul & Linda McCartney", "RAM", 1971, "rock", 12, "O primeiro disco assinado por Paul e Linda, depois dos Beatles. A crítica torceu o nariz na época; o tempo deu razão ao disco."),
  a("dummy", "Portishead", "Dummy", 1994, "eletronica", 11, "Beats lentos, scratches e a voz de Beth Gibbons. Um dos discos que definiram o trip-hop."),
  a("starboy", "The Weeknd", "Starboy", 2016, "pop", 18, "O pop de pista dele, com o Daft Punk na abertura e no fechamento."),
  a("elis-tom", "Elis Regina & Antônio Carlos Jobim", "Elis & Tom", 1974, "brasil", 14, "Gravado em Los Angeles, com Águas de Março abrindo o disco."),
  a("chronic", "Dr. Dre", "The Chronic", 1992, "rap", 16, "O G-funk da Costa Oeste: sintetizador, baixo grave e a estreia do Snoop Dogg."),
  a("ok-computer", "Radiohead", "OK Computer", 1997, "rock", 12, "Guitarras, eletrônica e uma ansiedade que parecia falar do futuro."),
  a("ram-daft", "Daft Punk", "Random Access Memories", 2013, "eletronica", 13, "O Daft Punk trocando as máquinas por músicos de estúdio, com Nile Rodgers e Giorgio Moroder."),
  a("purple-rain", "Prince", "Purple Rain", 1984, "pop", 9, "Trilha do filme, gravada com a The Revolution, e o auge do Prince."),
  a("sobrevivendo", "Racionais MC's", "Sobrevivendo no Inferno", 1997, "rap", 12, "O rap de São Paulo falando da periferia sem filtro. Virou leitura obrigatória no vestibular da Unicamp."),
  a("paranoid", "Black Sabbath", "Paranoid", 1970, "rock", 8, "Riffs graves e lentos que viraram a base do heavy metal."),
  a("tabua", "Jorge Ben Jor", "A Tábua de Esmeralda", 1974, "brasil", 12, "Samba, violão suingado e alquimia nas letras."),
  a("whats-going-on", "Marvin Gaye", "What's Going On", 1971, "pop", 9, "As faixas emendam uma na outra e falam de guerra, cidade e ecologia."),
  a("low-end-theory", "A Tribe Called Quest", "The Low End Theory", 1991, "rap", 14, "Rap em cima de jazz e de contrabaixo, com Ron Carter tocando numa das faixas."),
  a("man-machine", "Kraftwerk", "The Man-Machine", 1978, "eletronica", 6, "Seis faixas de sintetizador que influenciaram do synth-pop ao techno."),
  a("abbey-road", "The Beatles", "Abbey Road", 1969, "rock", 17, "O último disco que os Beatles gravaram juntos, com o medley do lado B."),
  a("construcao", "Chico Buarque", "Construção", 1971, "brasil", 10, "A faixa-título tem versos que terminam em proparoxítona e se reorganizam até o fim."),
  a("aquemini", "OutKast", "Aquemini", 1998, "rap", 16, "O rap de Atlanta com banda, funk e muita liberdade."),
  a("nevermind", "Nirvana", "Nevermind", 1991, "rock", 12, "O disco que levou o grunge para o mundo inteiro."),
  a("moon-safari", "Air", "Moon Safari", 1998, "eletronica", 10, "Sintetizador analógico e melodias calmas, do lado francês da eletrônica."),
  a("like-a-prayer", "Madonna", "Like a Prayer", 1989, "pop", 11, "O disco mais pessoal da Madonna até então."),
  a("os-mutantes", "Os Mutantes", "Os Mutantes", 1968, "brasil", 11, "A estreia da banda, com a Tropicália e a psicodelia no mesmo disco."),
  a("college-dropout", "Kanye West", "The College Dropout", 2004, "rap", 21, "A estreia de Kanye como rapper: soul acelerado nos samples e esquetes sobre largar a faculdade."),
  a("led-zeppelin-iv", "Led Zeppelin", "Led Zeppelin IV", 1971, "rock", 8, "Oito faixas, de Black Dog a When the Levee Breaks, passando por Stairway to Heaven."),
  a("adele-21", "Adele", "21", 2011, "pop", 11, "Um disco de fim de namoro que vendeu como poucos neste século."),
  a("getz-gilberto", "Stan Getz & João Gilberto", "Getz/Gilberto", 1964, "brasil", 8, "Gravado em Nova York em 1963: foi daqui que Garota de Ipanema, na voz de Astrud Gilberto, levou a bossa nova pro mundo."),
];

const byKey = new Map(CLASSICS.map((album) => [album.key, album]));
export const classicByKey = (key: string): ClassicAlbum | null => byKey.get(key) ?? null;

export interface ClassicCollection { key: string; name: string; albums: string[] }

/** As coleções da tabela: cada uma enche conforme os discos dela saem e são ouvidos. */
export const COLLECTIONS: ClassicCollection[] = [
  { key: "todos-os-tempos", name: "Clássicos de todos os tempos", albums: ["thriller", "dark-side", "rumours", "abbey-road", "whats-going-on", "ok-computer"] },
  { key: "seattle", name: "Os três de Seattle", albums: ["nevermind", "ten", "dirt"] },
  { key: "brasil", name: "Brasil essencial", albums: ["clube", "acabou-chorare", "transa", "elis-tom", "construcao", "tabua", "os-mutantes", "getz-gilberto"] },
  { key: "rap", name: "Rap que mudou o jogo", albums: ["illmatic", "chronic", "miseducation", "sobrevivendo", "ready-to-die", "college-dropout", "low-end-theory", "aquemini"] },
  { key: "eletronica", name: "Reis da eletrônica", albums: ["discovery", "man-machine", "dummy", "mezzanine", "moon-safari", "ram-daft"] },
  { key: "peso", name: "A trindade do peso", albums: ["paranoid", "led-zeppelin-iv", "dirt"] },
  { key: "pop", name: "Pop de madrugada", albums: ["purple-rain", "bad", "back-to-black", "starboy", "like-a-prayer", "adele-21"] },
  { key: "beatle", name: "Depois dos Beatles", albums: ["abbey-road", "ram"] },
];
