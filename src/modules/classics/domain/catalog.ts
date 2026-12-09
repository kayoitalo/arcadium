/**
 * A estante da jornada dos clássicos: discos que mudaram alguma coisa, um
 * por dia, ouvidos do começo ao fim. A lista é curada à mão; a edição, a
 * ordem e a duração das faixas vêm do catálogo da Apple no dia.
 *
 * Critério da curadoria: entra o disco que aparece em pelo menos duas listas
 * de consenso (Apple Music 100 Best, Paste 300, Best Ever Albums; no Brasil,
 * Rolling Stone Brasil 100 e Discoteca Básica 500), mais as discografias que
 * não dá pra cortar (Michael Jackson, Beatles, Stevie Wonder nos anos 70…).
 *
 * `tracks` é o tamanho da edição original: com ele a busca prefere a edição
 * certa à deluxe, e uma edição com faixas-bônus no fim é cortada ali.
 * `discs` só existe nos duplos. `why` é uma linha nossa, sem IA, que segura
 * a página quando o Gemini não escreve a matéria.
 */

export const CLASSIC_GENRES = ["mistura", "rock", "pop", "rap", "eletronica", "brasil", "jazz", "soul", "mundo", "folk"] as const;
export type ClassicGenre = (typeof CLASSIC_GENRES)[number];
export type AlbumGenre = Exclude<ClassicGenre, "mistura">;

export const GENRE_LABEL: Record<ClassicGenre, string> = {
  mistura: "mistura", rock: "rock", pop: "pop", rap: "rap", eletronica: "eletrônica", brasil: "brasil",
  jazz: "jazz", soul: "soul e funk", mundo: "mundo", folk: "folk",
};

export interface ClassicAlbum {
  key: string;
  artist: string;
  title: string;
  year: number;
  genre: AlbumGenre;
  tracks: number;
  why: string;
  /** Disco duplo na Apple (disco 1 e disco 2): sem isso, só o disco 1 conta. */
  discs?: number;
}

const a = (key: string, artist: string, title: string, year: number, genre: AlbumGenre, tracks: number, why: string, discs?: number): ClassicAlbum =>
  ({ key, artist, title, year, genre, tracks, why, ...(discs ? { discs } : {}) });

/** Cada caderno em ordem de saída: o primeiro que ainda não saiu é o próximo. */
const ESTANTE: ClassicAlbum[] = [
  // rock
  a("dark-side", "Pink Floyd", "The Dark Side of the Moon", 1973, "rock", 10, "Um disco pensado como peça única, de batimento a batimento. Ficou anos e anos na parada da Billboard."),
  a("revolver", "The Beatles", "Revolver", 1966, "rock", 14, "Os Beatles trocando o palco pelo estúdio: fita ao contrário, quarteto de cordas e cítara."),
  a("rumours", "Fleetwood Mac", "Rumours", 1977, "rock", 11, "Gravado enquanto os casais da banda se separavam, e as músicas falam disso sem disfarce."),
  a("velvet-nico", "The Velvet Underground & Nico", "The Velvet Underground & Nico", 1967, "rock", 11, "Vendeu pouco quando saiu, com a banana de Andy Warhol na capa, e virou a raiz do rock alternativo."),
  a("ok-computer", "Radiohead", "OK Computer", 1997, "rock", 12, "Guitarras, eletrônica e uma ansiedade que parecia falar do futuro."),
  a("london-calling", "The Clash", "London Calling", 1979, "rock", 19, "Punk com reggae, rockabilly e ska, num disco duplo vendido pelo preço de um simples."),
  a("led-zeppelin-iv", "Led Zeppelin", "Led Zeppelin IV", 1971, "rock", 8, "Oito faixas, de Black Dog a When the Levee Breaks, passando por Stairway to Heaven."),
  a("ziggy", "David Bowie", "The Rise and Fall of Ziggy Stardust and the Spiders from Mars", 1972, "rock", 11, "Bowie inventa um astro do rock vindo do espaço e canta o disco inteiro na pele dele."),
  a("nevermind", "Nirvana", "Nevermind", 1991, "rock", 12, "O disco que levou o grunge para o mundo inteiro."),
  a("born-to-run", "Bruce Springsteen", "Born to Run", 1975, "rock", 8, "Oito faixas sobre fugir de cidade pequena, com produção do tamanho de uma parede de som."),
  a("abbey-road", "The Beatles", "Abbey Road", 1969, "rock", 17, "O último disco que os Beatles gravaram juntos, com o medley do lado B."),
  a("remain-in-light", "Talking Heads", "Remain in Light", 1980, "rock", 8, "Funk e ritmos da África Ocidental em loops, produzido com Brian Eno."),
  a("exile", "The Rolling Stones", "Exile on Main St.", 1972, "rock", 18, "Gravado num porão no sul da França, misturando rock, blues, country e gospel."),
  a("kid-a", "Radiohead", "Kid A", 2000, "rock", 10, "Depois de OK Computer, a banda guardou as guitarras e foi pra eletrônica."),
  a("queen-is-dead", "The Smiths", "The Queen Is Dead", 1986, "rock", 10, "A guitarra de Johnny Marr e as letras de Morrissey no auge."),
  a("horses", "Patti Smith", "Horses", 1975, "rock", 8, "Poesia em cima de três acordes, produzida por John Cale. Abre com Gloria."),
  a("doolittle", "Pixies", "Doolittle", 1989, "rock", 15, "Verso baixo, refrão gritado: a dinâmica que Kurt Cobain disse ter copiado em Smells Like Teen Spirit."),
  a("sgt-pepper", "The Beatles", "Sgt. Pepper's Lonely Hearts Club Band", 1967, "rock", 13, "Uma banda de mentira tocando um show de mentira, e o estúdio usado como instrumento."),
  a("disintegration", "The Cure", "Disintegration", 1989, "rock", 12, "Longo, lento e melancólico, com Lovesong e Pictures of You."),
  a("joshua-tree", "U2", "The Joshua Tree", 1987, "rock", 11, "O U2 olhando pros Estados Unidos, com Where the Streets Have No Name abrindo."),
  a("ramones", "Ramones", "Ramones", 1976, "rock", 14, "Catorze faixas em menos de meia hora: a régua do punk."),
  a("wish-you-were-here", "Pink Floyd", "Wish You Were Here", 1975, "rock", 5, "Cinco faixas sobre ausência, com Shine On You Crazy Diamond pra Syd Barrett."),
  a("appetite", "Guns N' Roses", "Appetite for Destruction", 1987, "rock", 12, "A estreia mais vendida da história nos Estados Unidos."),
  a("unknown-pleasures", "Joy Division", "Unknown Pleasures", 1979, "rock", 10, "O pós-punk de Manchester, com a produção cheia de espaço de Martin Hannett. A capa é o gráfico de um pulsar."),
  a("master-of-puppets", "Metallica", "Master of Puppets", 1986, "rock", 8, "Thrash metal em oito faixas longas. O último disco com Cliff Burton no baixo."),
  a("is-this-it", "The Strokes", "Is This It", 2001, "rock", 11, "Onze faixas curtas que trouxeram de volta o rock de guitarra de Nova York."),
  a("rubber-soul", "The Beatles", "Rubber Soul", 1965, "rock", 14, "A virada dos Beatles pra dentro: letras pessoais, folk e a cítara de Norwegian Wood."),
  a("marquee-moon", "Television", "Marquee Moon", 1977, "rock", 8, "Duas guitarras conversando, no meio do punk de Nova York."),
  a("paranoid", "Black Sabbath", "Paranoid", 1970, "rock", 8, "Riffs graves e lentos que viraram a base do heavy metal."),
  a("loveless", "My Bloody Valentine", "Loveless", 1991, "rock", 11, "Guitarras em camadas, com a alavanca de trêmolo sempre em movimento. O disco que definiu o shoegaze."),
  a("in-rainbows", "Radiohead", "In Rainbows", 2007, "rock", 10, "Lançado na internet com preço livre: cada um pagava quanto quisesse."),
  a("the-white-album", "The Beatles", "The Beatles (White Album)", 1968, "rock", 30, "Trinta faixas, quase cada uma num gênero, gravadas com a banda já se separando.", 2),
  a("electric-ladyland", "The Jimi Hendrix Experience", "Electric Ladyland", 1968, "rock", 16, "O terceiro e último disco do Experience, com All Along the Watchtower."),
  a("automatic", "R.E.M.", "Automatic for the People", 1992, "rock", 12, "Cordas arranjadas por John Paul Jones e canções sobre morte e memória."),
  a("led-zeppelin-ii", "Led Zeppelin", "Led Zeppelin II", 1969, "rock", 9, "Gravado entre turnês, abrindo com Whole Lotta Love."),
  a("aeroplane", "Neutral Milk Hotel", "In the Aeroplane Over the Sea", 1998, "rock", 11, "Folk de garagem, metais e serrote, com letras inspiradas no diário de Anne Frank."),
  a("never-mind-the-bollocks", "Sex Pistols", "Never Mind the Bollocks, Here's the Sex Pistols", 1977, "rock", 12, "O único disco de estúdio dos Sex Pistols."),
  a("hunky-dory", "David Bowie", "Hunky Dory", 1971, "rock", 11, "Bowie ao piano, com Changes e Life on Mars?."),
  a("yankee-hotel-foxtrot", "Wilco", "Yankee Hotel Foxtrot", 2002, "rock", 11, "Recusado pela gravadora, foi liberado de graça na internet antes de sair."),
  a("ten", "Pearl Jam", "Ten", 1991, "rock", 11, "A estreia do Pearl Jam, com Eddie Vedder cantando histórias que não são dele."),
  a("night-at-the-opera", "Queen", "A Night at the Opera", 1975, "rock", 12, "O disco mais caro da época, com Bohemian Rhapsody fechando o lado B."),
  a("the-wall", "Pink Floyd", "The Wall", 1979, "rock", 26, "Uma ópera rock dupla sobre um astro que se isola atrás de um muro.", 2),
  a("whos-next", "The Who", "Who's Next", 1971, "rock", 9, "Sintetizador em loop e power chords, de Baba O'Riley a Won't Get Fooled Again."),
  a("low", "David Bowie", "Low", 1977, "rock", 11, "O primeiro da trilogia de Berlim: canções no lado A, instrumentais com Brian Eno no lado B."),
  a("back-in-black", "AC/DC", "Back in Black", 1980, "rock", 10, "Lançado meses depois da morte de Bon Scott, com Brian Johnson na voz."),
  a("the-bends", "Radiohead", "The Bends", 1995, "rock", 12, "O disco que tirou o Radiohead da sombra de Creep."),
  a("dirt", "Alice in Chains", "Dirt", 1992, "rock", 13, "O lado mais pesado e escuro de Seattle, com as vozes de Layne Staley e Jerry Cantrell juntas."),
  a("led-zeppelin-i", "Led Zeppelin", "Led Zeppelin", 1969, "rock", 9, "A estreia, gravada em cerca de trinta horas de estúdio."),
  a("morning-glory", "Oasis", "(What's the Story) Morning Glory?", 1995, "rock", 12, "O auge do britpop, com Wonderwall e Don't Look Back in Anger."),
  a("animals", "Pink Floyd", "Animals", 1977, "rock", 5, "Cães, porcos e ovelhas: a sociedade inglesa em cinco faixas."),
  a("funeral", "Arcade Fire", "Funeral", 2004, "rock", 10, "A estreia da banda de Montreal, gravada depois de mortes na família de vários integrantes."),
  a("help", "The Beatles", "Help!", 1965, "rock", 14, "Trilha do segundo filme, com Yesterday e Ticket to Ride."),
  a("physical-graffiti", "Led Zeppelin", "Physical Graffiti", 1975, "rock", 15, "Disco duplo com Kashmir, juntando sessões novas e sobras de discos anteriores.", 2),
  a("heroes", "David Bowie", "\"Heroes\"", 1977, "rock", 10, "Gravado em Berlim, perto do muro, com a guitarra de Robert Fripp."),
  a("grace", "Jeff Buckley", "Grace", 1994, "rock", 10, "O único disco de estúdio que Jeff Buckley lançou em vida, com a versão dele de Hallelujah."),
  a("hard-days-night", "The Beatles", "A Hard Day's Night", 1964, "rock", 13, "O primeiro disco só com canções de Lennon e McCartney."),
  a("led-zeppelin-iii", "Led Zeppelin", "Led Zeppelin III", 1970, "rock", 10, "O lado acústico, composto numa casa de campo no País de Gales."),
  a("siamese-dream", "The Smashing Pumpkins", "Siamese Dream", 1993, "rock", 13, "Camadas e mais camadas de guitarra gravadas por Billy Corgan."),
  a("magical-mystery-tour", "The Beatles", "Magical Mystery Tour", 1967, "rock", 11, "Trilha do filme de TV mais os singles do ano, com Strawberry Fields Forever."),
  a("let-it-be", "The Beatles", "Let It Be", 1970, "rock", 12, "O último disco lançado pelos Beatles, gravado antes de Abbey Road."),
  a("houses-of-the-holy", "Led Zeppelin", "Houses of the Holy", 1973, "rock", 8, "O Zeppelin tentando reggae, funk e balada, com The Rain Song."),
  a("station-to-station", "David Bowie", "Station to Station", 1976, "rock", 6, "Seis faixas longas entre o funk de Young Americans e a Berlim de Low."),
  a("please-please-me", "The Beatles", "Please Please Me", 1963, "rock", 14, "A estreia, quase toda gravada num único dia em Abbey Road."),
  a("with-the-beatles", "The Beatles", "With the Beatles", 1963, "rock", 14, "O segundo disco, lançado no mesmo ano, com All My Loving."),
  a("beatles-for-sale", "The Beatles", "Beatles for Sale", 1964, "rock", 14, "Gravado entre turnês, com country e folk aparecendo nas canções."),
  a("am", "Arctic Monkeys", "AM", 2013, "rock", 12, "Riffs lentos e graves com refrões de R&B."),

  // pop
  a("thriller", "Michael Jackson", "Thriller", 1982, "pop", 9, "O disco mais vendido da história, com Quincy Jones na produção. Sete das nove faixas viraram single."),
  a("pet-sounds", "The Beach Boys", "Pet Sounds", 1966, "pop", 13, "Brian Wilson no estúdio, com arranjos de orquestra pra canções pop."),
  a("purple-rain", "Prince", "Purple Rain", 1984, "pop", 9, "Trilha do filme, gravada com a The Revolution, e o auge do Prince."),
  a("back-to-black", "Amy Winehouse", "Back to Black", 2006, "pop", 11, "Soul dos anos 60 com a voz e as letras dela. Mark Ronson e Salaam Remi na produção."),
  a("off-the-wall", "Michael Jackson", "Off the Wall", 1979, "pop", 10, "A primeira parceria com Quincy Jones: disco, soul e a voz adulta de Michael."),
  a("hounds-of-love", "Kate Bush", "Hounds of Love", 1985, "pop", 12, "Um lado de canções, com Running Up That Hill, e outro de uma suíte sobre uma noite à deriva no mar."),
  a("lemonade", "Beyoncé", "Lemonade", 2016, "pop", 12, "Lançado junto com um filme, passando por rock, country e R&B."),
  a("sign-o-the-times", "Prince", "Sign o' the Times", 1987, "pop", 16, "Disco duplo em que Prince toca quase tudo sozinho.", 2),
  a("homogenic", "Björk", "Homogenic", 1997, "pop", 10, "Cordas e batidas eletrônicas, pensadas como a paisagem da Islândia."),
  a("bad", "Michael Jackson", "Bad", 1987, "pop", 11, "A volta depois de Thriller, de novo com Quincy Jones. Cinco singles chegaram ao topo da Billboard."),
  a("like-a-prayer", "Madonna", "Like a Prayer", 1989, "pop", 11, "O disco mais pessoal da Madonna até então."),
  a("adele-21", "Adele", "21", 2011, "pop", 11, "Um disco de fim de namoro que vendeu como poucos neste século."),
  a("control", "Janet Jackson", "Control", 1986, "pop", 9, "Janet com Jimmy Jam e Terry Lewis, decidindo o próprio som."),
  a("dangerous", "Michael Jackson", "Dangerous", 1991, "pop", 14, "Michael troca Quincy Jones por Teddy Riley e o new jack swing."),
  a("anti", "Rihanna", "ANTI", 2016, "pop", 13, "Rihanna longe do pop de rádio, de Work a uma versão de Tame Impala."),
  a("goodbye-yellow-brick-road", "Elton John", "Goodbye Yellow Brick Road", 1973, "pop", 17, "Disco duplo com Candle in the Wind, Bennie and the Jets e a faixa-título."),
  a("norman-rockwell", "Lana Del Rey", "Norman Fucking Rockwell!", 2019, "pop", 14, "Piano e canções longas sobre a Califórnia, com Jack Antonoff."),
  a("1999", "Prince", "1999", 1982, "pop", 11, "Sintetizador e bateria eletrônica: o som de Minneapolis tomando forma."),
  a("beyonce", "Beyoncé", "BEYONCÉ", 2013, "pop", 14, "Lançado de surpresa, de madrugada, com um vídeo pra cada faixa."),
  a("history", "Michael Jackson", "HIStory: Past, Present and Future, Book I", 1995, "pop", 30, "Um disco de sucessos e outro de inéditas, com Earth Song e They Don't Care About Us.", 2),
  a("post", "Björk", "Post", 1995, "pop", 11, "Do big band de It's Oh So Quiet à eletrônica de Hyperballad."),
  a("melodrama", "Lorde", "Melodrama", 2017, "pop", 11, "Uma festa contada do começo ao fim, com Jack Antonoff na produção."),
  a("jagged-little-pill", "Alanis Morissette", "Jagged Little Pill", 1995, "pop", 13, "Raiva sem filtro no rádio: You Oughta Know, Ironic, Hand in My Pocket."),
  a("fame-monster", "Lady Gaga", "The Fame Monster", 2009, "pop", 8, "Oito faixas, com Bad Romance, Telephone e Alejandro."),
  a("1989", "Taylor Swift", "1989", 2014, "pop", 13, "A virada de Taylor do country pro pop, com Max Martin e Shellback."),
  a("invincible", "Michael Jackson", "Invincible", 2001, "pop", 16, "O último disco de inéditas lançado em vida, com Rodney Jerkins na produção."),
  a("when-we-all-fall-asleep", "Billie Eilish", "WHEN WE ALL FALL ASLEEP, WHERE DO WE GO?", 2019, "pop", 14, "Gravado num quarto em Los Angeles com o irmão, Finneas."),
  a("body-talk", "Robyn", "Body Talk", 2010, "pop", 15, "Pop de pista sobre dançar sozinha, com Dancing on My Own."),
  a("faith", "George Michael", "Faith", 1987, "pop", 9, "A estreia solo de George Michael, que produziu e tocou quase tudo."),
  a("pure-heroine", "Lorde", "Pure Heroine", 2013, "pop", 10, "Gravado quando ela tinha 16 anos, com Royals."),

  // rap
  a("illmatic", "Nas", "Illmatic", 1994, "rap", 10, "Dez faixas, quarenta minutos, e a régua da escrita no rap de Nova York subiu."),
  a("miseducation", "Lauryn Hill", "The Miseducation of Lauryn Hill", 1998, "rap", 16, "Rap, soul e reggae no mesmo fôlego. Levou o Grammy de álbum do ano."),
  a("sobrevivendo", "Racionais MC's", "Sobrevivendo no Inferno", 1997, "rap", 12, "O rap de São Paulo falando da periferia sem filtro. Virou leitura obrigatória no vestibular da Unicamp."),
  a("ready-to-die", "The Notorious B.I.G.", "Ready to Die", 1994, "rap", 17, "A estreia de Biggie: a vida no Brooklyn contada do nascimento, na abertura, até a última faixa."),
  a("nation-of-millions", "Public Enemy", "It Takes a Nation of Millions to Hold Us Back", 1988, "rap", 16, "Ruído, sirene e samples empilhados pelo Bomb Squad, com Chuck D na frente."),
  a("chronic", "Dr. Dre", "The Chronic", 1992, "rap", 16, "O G-funk da Costa Oeste: sintetizador, baixo grave e a estreia do Snoop Dogg."),
  a("low-end-theory", "A Tribe Called Quest", "The Low End Theory", 1991, "rap", 14, "Rap em cima de jazz e de contrabaixo, com Ron Carter tocando numa das faixas."),
  a("aquemini", "OutKast", "Aquemini", 1998, "rap", 16, "O rap de Atlanta com banda, funk e muita liberdade."),
  a("36-chambers", "Wu-Tang Clan", "Enter the Wu-Tang (36 Chambers)", 1993, "rap", 12, "Nove MCs, batidas cruas do RZA e samples de filme de kung fu."),
  a("stankonia", "OutKast", "Stankonia", 2000, "rap", 24, "Rap, funk, rock e gospel no mesmo disco, com Ms. Jackson e B.O.B."),
  a("blueprint", "JAY-Z", "The Blueprint", 2001, "rap", 13, "Soul acelerado nos samples, com Kanye West e Just Blaze na produção."),
  a("madvillainy", "Madvillain", "Madvillainy", 2004, "rap", 22, "Madlib nas batidas, MF DOOM nas rimas, faixas curtas e quase nenhum refrão."),
  a("amarelo", "Emicida", "AmarElo", 2019, "rap", 11, "Rap com samba e gospel, e um verso de Belchior no centro do disco."),
  a("straight-outta-compton", "N.W.A", "Straight Outta Compton", 1988, "rap", 13, "O gangsta rap de Los Angeles chegando ao país inteiro, com Ice Cube, Eazy-E e Dr. Dre."),
  a("3-feet-high", "De La Soul", "3 Feet High and Rising", 1989, "rap", 24, "Esquetes, humor e samples de tudo quanto é disco, produzido por Prince Paul."),
  a("reasonable-doubt", "JAY-Z", "Reasonable Doubt", 1996, "rap", 14, "A estreia de Jay-Z, lançada pelo selo que ele mesmo fundou."),
  a("marshall-mathers", "Eminem", "The Marshall Mathers LP", 2000, "rap", 18, "O disco de rap vendido mais rápido da época, com Stan e The Real Slim Shady."),
  a("pauls-boutique", "Beastie Boys", "Paul's Boutique", 1989, "rap", 15, "Montado com centenas de samples pelos Dust Brothers."),
  a("the-score", "Fugees", "The Score", 1996, "rap", 13, "O trio de Nova Jersey com Lauryn Hill, Wyclef Jean e Pras. Tem a versão deles de Killing Me Softly."),
  a("mbdtf", "Kanye West", "My Beautiful Dark Twisted Fantasy", 2010, "rap", 13, "Gravado no Havaí com uma multidão de convidados, de Nicki Minaj a Bon Iver."),
  a("doggystyle", "Snoop Doggy Dogg", "Doggystyle", 1993, "rap", 18, "A estreia de Snoop, com Dr. Dre na produção."),
  a("things-fall-apart", "The Roots", "Things Fall Apart", 1999, "rap", 18, "Rap tocado por banda, com Erykah Badu em You Got Me."),
  a("college-dropout", "Kanye West", "The College Dropout", 2004, "rap", 21, "A estreia de Kanye como rapper: soul acelerado nos samples e esquetes sobre largar a faculdade."),
  a("supa-dupa-fly", "Missy Elliott", "Supa Dupa Fly", 1997, "rap", 17, "A estreia de Missy, com as batidas de Timbaland."),
  a("liquid-swords", "GZA", "Liquid Swords", 1995, "rap", 13, "O solo do GZA, com o RZA na produção e diálogos de filme de samurai."),
  a("nada-como-um-dia", "Racionais MC's", "Nada Como um Dia Após o Outro Dia", 2002, "rap", 21, "Disco duplo, com Vida Loka e Negro Drama.", 2),
  a("gkmc", "Kendrick Lamar", "good kid, m.A.A.d city", 2012, "rap", 12, "Um dia em Compton contado como um filme, do começo ao fim."),
  a("paid-in-full", "Eric B. & Rakim", "Paid in Full", 1987, "rap", 10, "Rakim mudou o jeito de rimar: mais calmo, mais denso."),
  a("tpab", "Kendrick Lamar", "To Pimp a Butterfly", 2015, "rap", 16, "Jazz, funk e um poema que vai crescendo até a última faixa."),
  a("flower-boy", "Tyler, The Creator", "Flower Boy", 2017, "rap", 14, "Tyler trocando o choque por melodia e confissão."),

  // eletrônica
  a("discovery", "Daft Punk", "Discovery", 2001, "eletronica", 14, "O house francês encontrando o disco dos anos 70 e o pop de rádio, com samples virando melodia."),
  a("dummy", "Portishead", "Dummy", 1994, "eletronica", 11, "Beats lentos, scratches e a voz de Beth Gibbons. Um dos discos que definiram o trip-hop."),
  a("selected-ambient", "Aphex Twin", "Selected Ambient Works 85-92", 1992, "eletronica", 13, "Richard D. James gravando em casa, ainda adolescente em boa parte das faixas."),
  a("blue-lines", "Massive Attack", "Blue Lines", 1991, "eletronica", 9, "A estreia do Massive Attack, com Unfinished Sympathy."),
  a("untrue", "Burial", "Untrue", 2007, "eletronica", 13, "Vozes recortadas, chiado de vinil e a madrugada de Londres."),
  a("trans-europe-express", "Kraftwerk", "Trans-Europe Express", 1977, "eletronica", 7, "O trem de sintetizador que o hip-hop e o techno sampleariam depois."),
  a("music-has-the-right", "Boards of Canada", "Music Has the Right to Children", 1998, "eletronica", 17, "Sintetizadores desafinados e vozes de criança, como fita velha de programa educativo."),
  a("mezzanine", "Massive Attack", "Mezzanine", 1998, "eletronica", 11, "Trip-hop de Bristol ficando mais sombrio, com a voz de Elizabeth Fraser em Teardrop."),
  a("endtroducing", "DJ Shadow", "Endtroducing.....", 1996, "eletronica", 13, "Feito quase todo com samples tirados de discos garimpados em sebo."),
  a("music-for-airports", "Brian Eno", "Ambient 1: Music for Airports", 1978, "eletronica", 4, "Quatro peças longas pra tocar num aeroporto. O disco que deu nome à música ambiente."),
  a("since-i-left-you", "The Avalanches", "Since I Left You", 2000, "eletronica", 18, "Mais de três mil samples costurados numa viagem de uma hora."),
  a("man-machine", "Kraftwerk", "The Man-Machine", 1978, "eletronica", 6, "Seis faixas de sintetizador que influenciaram do synth-pop ao techno."),
  a("ram-daft", "Daft Punk", "Random Access Memories", 2013, "eletronica", 13, "O Daft Punk trocando as máquinas por músicos de estúdio, com Nile Rodgers e Giorgio Moroder."),
  a("sound-of-silver", "LCD Soundsystem", "Sound of Silver", 2007, "eletronica", 9, "Dance-punk de Nova York, com All My Friends no meio."),
  a("another-green-world", "Brian Eno", "Another Green World", 1975, "eletronica", 14, "Eno deixando as canções de lado e pintando paisagens no estúdio."),
  a("homework", "Daft Punk", "Homework", 1997, "eletronica", 16, "A estreia do Daft Punk, com Around the World e Da Funk."),
  a("play", "Moby", "Play", 1999, "eletronica", 18, "Gravações antigas de blues e gospel em cima de batidas. Todas as faixas foram licenciadas pra publicidade ou cinema."),
  a("moon-safari", "Air", "Moon Safari", 1998, "eletronica", 10, "Sintetizador analógico e melodias calmas, do lado francês da eletrônica."),

  // brasil
  a("clube", "Milton Nascimento & Lô Borges", "Clube da Esquina", 1972, "brasil", 21, "A turma de Belo Horizonte misturando Beatles, toada mineira e jazz num disco duplo."),
  a("acabou-chorare", "Novos Baianos", "Acabou Chorare", 1972, "brasil", 10, "Rock, samba e choro na mesma roda, com a influência de João Gilberto, que andava com a turma."),
  a("construcao", "Chico Buarque", "Construção", 1971, "brasil", 10, "A faixa-título tem versos que terminam em proparoxítona e se reorganizam até o fim."),
  a("chega-de-saudade", "João Gilberto", "Chega de Saudade", 1959, "brasil", 12, "O violão e a voz baixinha que inventaram a bossa nova."),
  a("secos-molhados", "Secos & Molhados", "Secos & Molhados", 1973, "brasil", 13, "Rostos pintados, a voz de Ney Matogrosso e poemas de Vinicius e Manuel Bandeira musicados."),
  a("tabua", "Jorge Ben Jor", "A Tábua de Esmeralda", 1974, "brasil", 12, "Samba, violão suingado e alquimia nas letras."),
  a("tropicalia", "Vários Artistas", "Tropicália ou Panis et Circencis", 1968, "brasil", 12, "O manifesto da Tropicália: Caetano, Gil, Gal, Tom Zé, Mutantes e Nara, com arranjos de Rogério Duprat."),
  a("transa", "Caetano Veloso", "Transa", 1972, "brasil", 7, "Gravado no exílio em Londres, com inglês, português e reggae na mesma faixa."),
  a("elis-tom", "Elis Regina & Antônio Carlos Jobim", "Elis & Tom", 1974, "brasil", 14, "Gravado em Los Angeles, com Águas de Março abrindo o disco."),
  a("cartola-1976", "Cartola", "Cartola", 1976, "brasil", 12, "O segundo disco de Cartola, com As Rosas Não Falam e O Mundo É um Moinho."),
  a("os-mutantes", "Os Mutantes", "Os Mutantes", 1968, "brasil", 11, "A estreia da banda, com a Tropicália e a psicodelia no mesmo disco."),
  a("da-lama", "Chico Science & Nação Zumbi", "Da Lama ao Caos", 1994, "brasil", 13, "O manguebeat de Recife: tambores de maracatu, guitarra pesada e hip-hop."),
  a("cabeca-dinossauro", "Titãs", "Cabeça Dinossauro", 1986, "brasil", 13, "Punk, funk e reggae contra a igreja, a polícia e o Estado."),
  a("afro-sambas", "Baden Powell & Vinicius de Moraes", "Os Afro-Sambas", 1966, "brasil", 8, "Violão e candomblé: os cantos de santo da Bahia virando samba."),
  a("fruto-proibido", "Rita Lee & Tutti Frutti", "Fruto Proibido", 1975, "brasil", 9, "O rock brasileiro dos anos 70 no auge, com Agora Só Falta Você e Ovelha Negra."),
  a("krig-ha", "Raul Seixas", "Krig-ha, Bandolo!", 1973, "brasil", 11, "A estreia solo de Raul, com Ouro de Tolo e Metamorfose Ambulante."),
  a("alucinacao", "Belchior", "Alucinação", 1976, "brasil", 10, "Como Nossos Pais, Velha Roupa Colorida e Apenas um Rapaz Latino-Americano no mesmo disco."),
  a("samba-esquema-novo", "Jorge Ben", "Samba Esquema Novo", 1963, "brasil", 11, "A estreia de Jorge Ben, com Mas Que Nada e um violão que ninguém tocava igual."),
  a("racional", "Tim Maia", "Racional, Vol. 1", 1975, "brasil", 9, "O funk mais pesado de Tim Maia, feito na fase da seita Universo em Desencanto. Ele mesmo tirou o disco de circulação depois."),
  a("carlos-erasmo", "Erasmo Carlos", "Carlos, Erasmo", 1971, "brasil", 12, "Erasmo deixando a Jovem Guarda pra trás, com soul e psicodelia."),
  a("tim-maia-1970", "Tim Maia", "Tim Maia", 1970, "brasil", 12, "A estreia de Tim Maia, trazendo o soul americano pro português."),
  a("perola-negra", "Luiz Melodia", "Pérola Negra", 1973, "brasil", 11, "A estreia de Luiz Melodia, do Estácio, misturando samba, blues e rock."),
  a("dois", "Legião Urbana", "Dois", 1986, "brasil", 12, "Com Eduardo e Mônica, Tempo Perdido e Índios."),
  a("expresso-2222", "Gilberto Gil", "Expresso 2222", 1972, "brasil", 9, "O primeiro disco de Gil depois do exílio, com forró, rock e Back in Bahia."),
  a("afrociberdelia", "Chico Science & Nação Zumbi", "Afrociberdelia", 1996, "brasil", 19, "O segundo e último disco com Chico Science, que morreu no ano seguinte."),
  a("coisas", "Moacir Santos", "Coisas", 1965, "brasil", 10, "Dez peças numeradas, de jazz afro-brasileiro, pelo maestro pernambucano."),
  a("selvagem", "Os Paralamas do Sucesso", "Selvagem?", 1986, "brasil", 9, "Os Paralamas trocando o rock inglês pelo reggae, o funk e a música africana."),
  a("refazenda", "Gilberto Gil", "Refazenda", 1975, "brasil", 11, "O primeiro da trilogia Re: o Gil do interior, do baião e da roça."),
  a("loki", "Arnaldo Baptista", "Lóki?", 1974, "brasil", 10, "O disco solo de Arnaldo depois de deixar os Mutantes, só com piano, baixo e bateria."),
  a("estudando-o-samba", "Tom Zé", "Estudando o Samba", 1976, "brasil", 12, "Tom Zé desmontando o samba peça por peça. David Byrne relançou o disco nos anos 90."),
  a("falso-brilhante", "Elis Regina", "Falso Brilhante", 1976, "brasil", 10, "O disco do espetáculo de Elis, com Como Nossos Pais e Velha Roupa Colorida."),
  a("refavela", "Gilberto Gil", "Refavela", 1977, "brasil", 10, "Gravado na volta de Gil da Nigéria, onde tocou no Festac, o festival de artes negras de Lagos."),
  a("africa-brasil", "Jorge Ben", "África Brasil", 1976, "brasil", 11, "Jorge troca o violão pela guitarra elétrica, com Taj Mahal e Ponta de Lança Africano."),
  a("maria-fumaca", "Banda Black Rio", "Maria Fumaça", 1977, "brasil", 10, "Samba e funk instrumental, com metais na frente."),
  a("divina-comedia", "Os Mutantes", "A Divina Comédia ou Ando Meio Desligado", 1970, "brasil", 11, "Os Mutantes mais rock e mais psicodélicos."),
  a("getz-gilberto", "Stan Getz & João Gilberto", "Getz/Gilberto", 1964, "brasil", 8, "Gravado em Nova York em 1963: foi daqui que Garota de Ipanema, na voz de Astrud Gilberto, levou a bossa nova pro mundo."),
  a("roots", "Sepultura", "Roots", 1996, "brasil", 16, "Metal com percussão brasileira e os índios xavantes numa das faixas."),
  a("realce", "Gilberto Gil", "Realce", 1979, "brasil", 9, "O fecho da trilogia Re, com disco e funk gravados em Los Angeles."),
  a("bloco-do-eu-sozinho", "Los Hermanos", "Bloco do Eu Sozinho", 2001, "brasil", 15, "Los Hermanos dando as costas pro hit Anna Júlia e fazendo o disco que quiseram."),
  a("mulher-do-fim-do-mundo", "Elza Soares", "A Mulher do Fim do Mundo", 2015, "brasil", 11, "Elza aos 78 anos, com a vanguarda paulistana no samba sujo e barulhento."),

  // jazz
  a("kind-of-blue", "Miles Davis", "Kind of Blue", 1959, "jazz", 5, "Cinco faixas tocadas em cima de escalas, não de acordes. O disco de jazz mais vendido."),
  a("love-supreme", "John Coltrane", "A Love Supreme", 1965, "jazz", 4, "Uma suíte em quatro partes, gravada numa única sessão de dezembro de 1964."),
  a("time-out", "The Dave Brubeck Quartet", "Time Out", 1959, "jazz", 7, "Compassos fora do comum: Take Five em cinco por quatro, Blue Rondo à la Turk em nove por oito."),
  a("bitches-brew", "Miles Davis", "Bitches Brew", 1970, "jazz", 6, "Jazz elétrico, com guitarra, teclados e fita editada no estúdio.", 2),
  a("mingus-ah-um", "Charles Mingus", "Mingus Ah Um", 1959, "jazz", 9, "Gospel e blues numa banda grande, com homenagens a Lester Young e Duke Ellington."),
  a("black-saint", "Charles Mingus", "The Black Saint and the Sinner Lady", 1963, "jazz", 4, "Uma suíte de balé pra banda de onze músicos."),
  a("head-hunters", "Herbie Hancock", "Head Hunters", 1973, "jazz", 4, "Jazz com funk e sintetizador. Chameleon abre o disco com mais de quinze minutos."),
  a("shape-of-jazz", "Ornette Coleman", "The Shape of Jazz to Come", 1959, "jazz", 6, "Sem piano e sem acordes marcados: o começo do free jazz."),
  a("somethin-else", "Cannonball Adderley", "Somethin' Else", 1958, "jazz", 5, "Miles Davis tocando como convidado de Cannonball, com Autumn Leaves na abertura."),
  a("out-to-lunch", "Eric Dolphy", "Out to Lunch!", 1964, "jazz", 5, "Vibrafone, clarone e flauta, num jazz que vai pra fora sem perder o swing."),
  a("lady-in-satin", "Billie Holiday", "Lady in Satin", 1958, "jazz", 12, "Billie com orquestra de cordas, a voz já gasta, um ano antes de morrer."),
  a("karma", "Pharoah Sanders", "Karma", 1969, "jazz", 2, "The Creator Has a Master Plan ocupa quase o disco inteiro."),
  a("ella-louis", "Ella Fitzgerald & Louis Armstrong", "Ella and Louis", 1956, "jazz", 11, "Duas vozes, onze standards e Oscar Peterson no piano."),
  a("journey-satchidananda", "Alice Coltrane", "Journey in Satchidananda", 1971, "jazz", 5, "Harpa, tambura e Pharoah Sanders: jazz espiritual com a Índia no horizonte."),
  a("in-a-silent-way", "Miles Davis", "In a Silent Way", 1969, "jazz", 2, "Dois lados longos e calmos, montados por Teo Macero na edição de fita."),

  // soul e funk
  a("whats-going-on", "Marvin Gaye", "What's Going On", 1971, "soul", 9, "As faixas emendam uma na outra e falam de guerra, cidade e ecologia."),
  a("songs-in-the-key", "Stevie Wonder", "Songs in the Key of Life", 1976, "soul", 21, "Disco duplo com um EP de brinde, de Sir Duke a As.", 2),
  a("i-never-loved", "Aretha Franklin", "I Never Loved a Man the Way I Love You", 1967, "soul", 11, "A primeira de Aretha na Atlantic, gravada em parte em Muscle Shoals. Tem Respect."),
  a("innervisions", "Stevie Wonder", "Innervisions", 1973, "soul", 9, "Stevie Wonder tocando quase todos os instrumentos, aos 23 anos."),
  a("blonde", "Frank Ocean", "Blonde", 2016, "soul", 17, "Lançado de forma independente, quatro anos depois de channel ORANGE, com quase nenhuma bateria."),
  a("maggot-brain", "Funkadelic", "Maggot Brain", 1971, "soul", 7, "Abre com dez minutos de solo de guitarra de Eddie Hazel."),
  a("voodoo", "D'Angelo", "Voodoo", 2000, "soul", 13, "Gravado no Electric Lady com Questlove na bateria, com a batida de propósito um pouco atrasada."),
  a("talking-book", "Stevie Wonder", "Talking Book", 1972, "soul", 10, "Superstition e You Are the Sunshine of My Life, com Stevie nos sintetizadores."),
  a("otis-blue", "Otis Redding", "Otis Blue: Otis Redding Sings Soul", 1965, "soul", 11, "Tem a versão original de Respect, que Aretha Franklin transformaria dois anos depois."),
  a("baduizm", "Erykah Badu", "Baduizm", 1997, "soul", 14, "A estreia de Erykah Badu, com jazz na voz e On & On."),
  a("riot", "Sly & The Family Stone", "There's a Riot Goin' On", 1971, "soul", 12, "Mais lento e mais escuro que tudo que a banda tinha feito, com bateria eletrônica em várias faixas."),
  a("love-deluxe", "Sade", "Love Deluxe", 1992, "soul", 9, "Sade com No Ordinary Love e Cherish the Day."),
  a("lady-soul", "Aretha Franklin", "Lady Soul", 1968, "soul", 10, "Com Chain of Fools e (You Make Me Feel Like) A Natural Woman."),
  a("channel-orange", "Frank Ocean", "channel ORANGE", 2012, "soul", 17, "A estreia de Frank Ocean, com Thinkin Bout You e Pyramids."),
  a("dusty-in-memphis", "Dusty Springfield", "Dusty in Memphis", 1969, "soul", 11, "Uma cantora inglesa gravando soul em Memphis, com Son of a Preacher Man."),
  a("fulfillingness", "Stevie Wonder", "Fulfillingness' First Finale", 1974, "soul", 10, "Gravado depois do acidente de carro que quase matou Stevie em 1973."),
  a("i-put-a-spell", "Nina Simone", "I Put a Spell on You", 1965, "soul", 12, "Nina com orquestra, de Feeling Good à faixa-título."),
  a("mothership", "Parliament", "Mothership Connection", 1975, "soul", 7, "O P-Funk de George Clinton chegando do espaço."),
  a("seat-at-the-table", "Solange", "A Seat at the Table", 2016, "soul", 21, "Canções e falas sobre ser uma mulher negra nos Estados Unidos."),

  // mundo
  a("exodus", "Bob Marley & The Wailers", "Exodus", 1977, "mundo", 10, "Gravado em Londres, depois do atentado que Marley sofreu em Kingston."),
  a("buena-vista", "Buena Vista Social Club", "Buena Vista Social Club", 1997, "mundo", 14, "Ry Cooder reunindo músicos cubanos veteranos num estúdio de Havana."),
  a("graceland", "Paul Simon", "Graceland", 1986, "mundo", 11, "Gravado em boa parte em Joanesburgo, com músicos sul-africanos, ainda no apartheid."),
  a("leyenda", "Camarón de la Isla", "La Leyenda del Tiempo", 1979, "mundo", 10, "Flamenco com baixo elétrico, teclado e poemas de Lorca. Os puristas rejeitaram na época."),
  a("burnin", "The Wailers", "Burnin'", 1973, "mundo", 10, "O último disco com Peter Tosh e Bunny Wailer, com Get Up, Stand Up e I Shot the Sheriff."),
  a("mulatu-of-ethiopia", "Mulatu Astatke", "Mulatu of Ethiopia", 1972, "mundo", 7, "O ethio-jazz gravado em Nova York: escalas etíopes, metais e vibrafone."),
  a("un-verano", "Bad Bunny", "Un Verano Sin Ti", 2022, "mundo", 23, "Reggaeton, dembow e bachata. Foi o disco mais ouvido do mundo no ano."),
  a("siembra", "Willie Colón & Rubén Blades", "Siembra", 1978, "mundo", 7, "Salsa de Nova York com crônica de bairro. Tem Pedro Navaja."),
  a("talking-timbuktu", "Ali Farka Touré & Ry Cooder", "Talking Timbuktu", 1994, "mundo", 10, "O blues do Mali na guitarra de Ali Farka Touré, com Ry Cooder do lado."),
  a("long-season", "Fishmans", "Long Season", 1996, "mundo", 1, "Uma faixa só, de 35 minutos, da banda de Tóquio."),

  // folk
  a("blue", "Joni Mitchell", "Blue", 1971, "folk", 10, "Voz, violão, piano e o dulcimer dos Apalaches, quase sem banda."),
  a("highway-61", "Bob Dylan", "Highway 61 Revisited", 1965, "folk", 9, "Dylan com banda elétrica, abrindo com Like a Rolling Stone."),
  a("tapestry", "Carole King", "Tapestry", 1971, "folk", 12, "Canções que ela tinha escrito pra outras vozes, agora na dela."),
  a("blood-on-the-tracks", "Bob Dylan", "Blood on the Tracks", 1975, "folk", 10, "Dylan no fim do casamento, com Tangled Up in Blue."),
  a("pink-moon", "Nick Drake", "Pink Moon", 1972, "folk", 11, "Voz e violão em vinte e oito minutos, gravado em duas noites."),
  a("astral-weeks", "Van Morrison", "Astral Weeks", 1968, "folk", 8, "Gravado em dois dias com músicos de jazz que quase não ensaiaram."),
  a("after-the-gold-rush", "Neil Young", "After the Gold Rush", 1970, "folk", 11, "Neil Young entre o violão e a guitarra suja, com Southern Man."),
  a("bridge", "Simon & Garfunkel", "Bridge over Troubled Water", 1970, "folk", 11, "O último disco da dupla em estúdio."),
  a("leonard-cohen", "Leonard Cohen", "Songs of Leonard Cohen", 1967, "folk", 10, "A estreia de um poeta de 33 anos, com Suzanne e So Long, Marianne."),
  a("blonde-on-blonde", "Bob Dylan", "Blonde on Blonde", 1966, "folk", 14, "Gravado em Nashville, um dos primeiros discos duplos do rock."),
  a("carrie-lowell", "Sufjan Stevens", "Carrie & Lowell", 2015, "folk", 11, "Sobre a mãe dele, que morreu em 2012, quase só com violão e voz."),
  a("court-and-spark", "Joni Mitchell", "Court and Spark", 1974, "folk", 11, "Joni encontrando o jazz, com a banda L.A. Express."),
  a("illinois", "Sufjan Stevens", "Illinois", 2005, "folk", 22, "Um disco inteiro sobre um estado americano, com metais e coro."),
  a("for-emma", "Bon Iver", "For Emma, Forever Ago", 2007, "folk", 9, "Gravado sozinho numa cabana no Wisconsin, durante um inverno."),
  a("car-wheels", "Lucinda Williams", "Car Wheels on a Gravel Road", 1998, "folk", 13, "Country e rock do sul dos Estados Unidos, depois de anos de regravações."),
  a("golden-hour", "Kacey Musgraves", "Golden Hour", 2018, "folk", 13, "Country com disco e brilho, ganhou o Grammy de álbum do ano."),
];

/** Na mistura, uma volta por todos os cadernos antes de repetir um: rock, pop, rap, eletrônica, brasil, jazz, soul, mundo, folk. */
function porRodadas(estante: ClassicAlbum[]): ClassicAlbum[] {
  const cadernos = CLASSIC_GENRES.filter((genre): genre is AlbumGenre => genre !== "mistura").map((genre) => estante.filter((album) => album.genre === genre));
  const ordem: ClassicAlbum[] = [];
  for (let volta = 0; ordem.length < estante.length; volta += 1) for (const caderno of cadernos) if (caderno[volta]) ordem.push(caderno[volta]);
  return ordem;
}

/** A ordem importa: na mistura, o próximo disco é o primeiro da lista que ainda não saiu e não repete o caderno de ontem. */
export const CLASSICS: ClassicAlbum[] = porRodadas(ESTANTE);

const byKey = new Map(CLASSICS.map((album) => [album.key, album]));
export const classicByKey = (key: string): ClassicAlbum | null => byKey.get(key) ?? null;

export interface ClassicCollection { key: string; name: string; albums: string[] }

/**
 * As coleções da tabela: cada uma enche conforme os discos dela saem e são
 * ouvidos. Duas famílias: as discografias que não dá pra cortar, e os cortes
 * que atravessam os cadernos.
 */
export const COLLECTIONS: ClassicCollection[] = [
  // o consenso: os que estão em todas as listas
  { key: "ninguem-discute", name: "Os que ninguém discute", albums: ["abbey-road", "pet-sounds", "whats-going-on", "blue", "kind-of-blue", "thriller", "dark-side", "revolver", "velvet-nico", "ok-computer", "rumours", "songs-in-the-key", "miseducation", "clube", "acabou-chorare", "london-calling", "love-supreme", "purple-rain"] },
  // discografias
  { key: "mj", name: "Michael Jackson, de Off the Wall a Invincible", albums: ["off-the-wall", "thriller", "bad", "dangerous", "history", "invincible"] },
  { key: "beatles", name: "Beatles, de Please Please Me a Let It Be", albums: ["please-please-me", "with-the-beatles", "hard-days-night", "beatles-for-sale", "help", "rubber-soul", "revolver", "sgt-pepper", "magical-mystery-tour", "the-white-album", "abbey-road", "let-it-be"] },
  { key: "stevie", name: "Stevie Wonder, de Talking Book a Songs in the Key of Life", albums: ["talking-book", "innervisions", "fulfillingness", "songs-in-the-key"] },
  { key: "zeppelin", name: "Led Zeppelin, do I ao Physical Graffiti", albums: ["led-zeppelin-i", "led-zeppelin-ii", "led-zeppelin-iii", "led-zeppelin-iv", "houses-of-the-holy", "physical-graffiti"] },
  { key: "floyd", name: "Pink Floyd, de Dark Side a The Wall", albums: ["dark-side", "wish-you-were-here", "animals", "the-wall"] },
  { key: "bowie", name: "Bowie nos anos 70", albums: ["hunky-dory", "ziggy", "station-to-station", "low", "heroes"] },
  { key: "radiohead", name: "Radiohead no auge", albums: ["the-bends", "ok-computer", "kid-a", "in-rainbows"] },
  { key: "prince", name: "Prince nos anos 80", albums: ["1999", "purple-rain", "sign-o-the-times"] },
  { key: "gil-re", name: "Gil, a trilogia Re", albums: ["refazenda", "refavela", "realce"] },
  { key: "jorge-ben", name: "Jorge Ben", albums: ["samba-esquema-novo", "tabua", "africa-brasil"] },
  { key: "mutantes", name: "Os Mutantes e o Arnaldo", albums: ["os-mutantes", "divina-comedia", "loki"] },
  { key: "miles", name: "Miles Davis, do modal ao elétrico", albums: ["kind-of-blue", "in-a-silent-way", "bitches-brew"] },
  { key: "racionais", name: "Racionais MC's", albums: ["sobrevivendo", "nada-como-um-dia"] },
  // cortes
  { key: "estreias", name: "Primeiro disco, de cara", albums: ["illmatic", "ramones", "velvet-nico", "unknown-pleasures", "ten", "dummy", "os-mutantes", "da-lama", "is-this-it", "reasonable-doubt", "ready-to-die", "funeral", "horses", "appetite", "samba-esquema-novo", "tim-maia-1970", "chega-de-saudade", "baduizm", "supa-dupa-fly"] },
  { key: "longe-de-casa", name: "Feitos longe de casa", albums: ["transa", "exodus", "graceland", "elis-tom", "getz-gilberto", "talking-timbuktu", "exile", "heroes", "low", "dusty-in-memphis"] },
  { key: "1971", name: "O ano de 1971", albums: ["whats-going-on", "blue", "tapestry", "led-zeppelin-iv", "construcao", "riot", "hunky-dory", "maggot-brain", "carlos-erasmo", "whos-next"] },
  { key: "1972", name: "O ano de 1972", albums: ["clube", "acabou-chorare", "transa", "exile", "ziggy", "talking-book", "pink-moon", "expresso-2222"] },
  { key: "meia-hora", name: "Cabem em quarenta minutos", albums: ["ramones", "pink-moon", "love-supreme", "man-machine", "whats-going-on", "time-out", "illmatic", "blue", "born-to-run"] },
  { key: "samples", name: "Feitos de outros discos", albums: ["endtroducing", "play", "discovery", "since-i-left-you", "pauls-boutique", "3-feet-high", "madvillainy", "college-dropout", "low-end-theory", "amarelo"] },
  { key: "duplos", name: "Discos duplos", albums: ["the-white-album", "exile", "london-calling", "the-wall", "physical-graffiti", "songs-in-the-key", "sign-o-the-times", "blonde-on-blonde", "clube", "bitches-brew", "goodbye-yellow-brick-road", "nada-como-um-dia"] },
  { key: "tropicalia", name: "Tropicália e os filhos dela", albums: ["tropicalia", "os-mutantes", "transa", "expresso-2222", "secos-molhados", "estudando-o-samba", "acabou-chorare"] },
  { key: "samba-e-bossa", name: "Do samba à bossa", albums: ["chega-de-saudade", "getz-gilberto", "afro-sambas", "cartola-1976", "elis-tom", "samba-esquema-novo", "coisas"] },
  { key: "rock-br", name: "Rock brasileiro", albums: ["krig-ha", "fruto-proibido", "cabeca-dinossauro", "dois", "selvagem", "loki", "da-lama", "roots", "bloco-do-eu-sozinho"] },
  { key: "costa-leste-oeste", name: "Costa Leste, Costa Oeste", albums: ["illmatic", "ready-to-die", "36-chambers", "reasonable-doubt", "chronic", "straight-outta-compton", "doggystyle", "gkmc"] },
  { key: "groove", name: "Groove", albums: ["whats-going-on", "innervisions", "riot", "maggot-brain", "mothership", "head-hunters", "voodoo", "racional", "maria-fumaca", "mulatu-of-ethiopia"] },
  { key: "jazz", name: "Jazz pra começar", albums: ["kind-of-blue", "time-out", "love-supreme", "mingus-ah-um", "somethin-else", "ella-louis", "head-hunters", "lady-in-satin"] },
  { key: "jazz-fundo", name: "Jazz pra ir mais fundo", albums: ["black-saint", "shape-of-jazz", "out-to-lunch", "karma", "journey-satchidananda", "bitches-brew", "in-a-silent-way"] },
  { key: "voz-violao", name: "Voz e violão", albums: ["pink-moon", "for-emma", "carrie-lowell", "blue", "leonard-cohen", "chega-de-saudade", "talking-timbuktu"] },
  { key: "barulho", name: "Do punk ao barulho", albums: ["ramones", "never-mind-the-bollocks", "london-calling", "unknown-pleasures", "marquee-moon", "doolittle", "loveless", "nevermind", "cabeca-dinossauro"] },
  { key: "peso", name: "Peso", albums: ["paranoid", "led-zeppelin-iv", "master-of-puppets", "back-in-black", "appetite", "dirt", "roots"] },
  { key: "seattle", name: "Seattle", albums: ["nevermind", "ten", "dirt"] },
  { key: "madrugada", name: "Pra ouvir de madrugada", albums: ["mezzanine", "untrue", "music-for-airports", "selected-ambient", "blonde", "pink-moon", "music-has-the-right", "norman-rockwell"] },
  { key: "pop", name: "Pop de rádio que ficou", albums: ["thriller", "purple-rain", "like-a-prayer", "back-to-black", "adele-21", "control", "jagged-little-pill", "1989", "fame-monster", "faith"] },
  { key: "elas", name: "Elas no comando", albums: ["blue", "tapestry", "hounds-of-love", "horses", "lemonade", "homogenic", "miseducation", "back-to-black", "lady-soul", "fruto-proibido", "mulher-do-fim-do-mundo", "baduizm"] },
];
