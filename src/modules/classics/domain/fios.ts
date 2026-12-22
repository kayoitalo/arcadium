/*
 * SPOILER: quem ouve o Clássico não deve ler este arquivo.
 *
 * Os fios: grupos de 2 a 4 discos ligados por um segredo, que saem na mesma
 * semana misturados com discos soltos. A folha dá só a pista; o fecho aparece
 * quando o último disco do fio termina. Escritos à mão, sem IA na hora.
 */
import { classicByKey, type AlbumGenre } from "./catalog";
import { daysBetween } from "./calendar";

export interface Fio {
  /** O nome do segredo, revelado junto com o fecho. */
  segredo: string;
  /** O que a folha diz enquanto o fio corre: ajuda a adivinhar sem dar nome a ninguém. */
  pista: string;
  /** O que liga os discos. */
  fecho: string;
  /** Na ordem em que saem: o efeito antes, a origem no fim. */
  discos: string[];
}

const f = (discos: string, segredo: string, pista: string, fecho: string): Fio => ({ segredo, pista, fecho, discos: discos.split(" ") });

export const FIOS: readonly Fio[] = [
  f("chronic machine-head exile led-zeppelin-iv", "O mesmo caminhão", "Tem um caminhão estacionado do lado de fora.",
    "O estúdio móvel dos Rolling Stones, um caminhão cheio de equipamento, gravou Exile on Main St., boa parte do Led Zeppelin IV e Machine Head. The Chronic entra pela bateria: Dr. Dre usou a de When the Levee Breaks, do Led Zeppelin."),
  f("doggystyle seat-at-the-table tpab mothership", "A nave do George Clinton", "Uma nave espacial pousou nos anos 70 e muita gente ainda viaja nela.",
    "George Clinton e o P-Funk. Snoop usa Atomic Dog, dele; Solange homenageia Junie Morrison, que passou pelo Funkadelic; Kendrick chama o próprio Clinton pra abrir o disco. Mothership Connection é a nave."),
  f("sobrevivendo samba-esquema-noise samba-esquema-novo", "O violão do Jorge Ben", "Um violão de 1963 continua sendo citado.",
    "Jorge Ben. Os Racionais abrem com Jorge da Capadócia, dele, e o Mundo Livre S/A brinca com o título de Samba Esquema Novo, a estreia dele."),
  f("the-score babylon-by-gus realce burnin", "Bob Marley em outros sotaques", "Uma voz de Kingston aparece onde não está na capa.",
    "Bob Marley. Os Fugees e Gilberto Gil regravaram No Woman, No Cry, cada um na sua língua. Black Alien brincou com o título de Babylon by Bus. Burnin' é Marley ainda com os Wailers."),
  f("low-end-theory baduizm head-hunters", "O quinteto do Miles", "Dois músicos da mesma banda dos anos 60 foram parar em lugares bem diferentes.",
    "O quinteto de Miles Davis nos anos 60 tinha Ron Carter no contrabaixo e Herbie Hancock no piano. Carter toca em The Low End Theory e em Baduizm; Hancock fez Head Hunters."),
  f("horses black-saint astral-weeks", "Em volta do Van Morrison", "Um cantor irlandês está em dois deles, e um violão está em dois também.",
    "Gloria, que abre Horses, é de Van Morrison, do tempo da banda Them. E o violão de Astral Weeks, dele, é de Jay Berliner, o mesmo que tocou com Mingus em The Black Saint and the Sinner Lady."),
  f("take-care luz-djavan talking-book", "A gaita do Stevie Wonder", "Presta atenção em quem sopra.",
    "Stevie Wonder. A gaita que aparece em Take Care, do Drake, e em Samurai, do Djavan, é dele. Talking Book é ele no próprio disco."),
  f("ram-daft things-fall-apart voodoo electric-ladyland", "O estúdio do Hendrix", "Um endereço em Nova York, e quem mandou construir.",
    "O Electric Lady, estúdio que Jimi Hendrix construiu em Nova York e que lembra o título de Electric Ladyland. D'Angelo fez Voodoo lá, os Roots gravaram Things Fall Apart no mesmo lugar e na mesma época, e o Daft Punk passou por ele em Random Access Memories."),
  f("chega-de-saudade time-out shape-of-jazz", "1959", "Olha pro calendário, não pro mapa.",
    "Os três são de 1959. No Rio, João Gilberto inventava a bossa nova; nos Estados Unidos, Dave Brubeck mexia nos compassos do jazz e Ornette Coleman jogava os acordes fora."),
  f("kid-a mingus-ah-um selected-ambient", "O que o Radiohead ouvia", "Um deles não existiria sem o que a banda andava ouvindo.",
    "Kid A. Os metais bagunçados de The National Anthem vieram da admiração da banda por Charles Mingus, e Thom Yorke andava ouvindo eletrônica, como Aphex Twin."),
  f("joshua-tree low music-for-airports", "Brian Eno na sala", "A mesma pessoa estava na sala, quase nunca na frente do microfone.",
    "Brian Eno. Produziu The Joshua Tree com Daniel Lanois, esteve com Bowie no lado instrumental de Low e fez sozinho Music for Airports."),
  f("sound-of-silver station-to-station trans-europe-express", "O trem de Bowie e Kraftwerk", "Dá pra ir de um pro outro de trem.",
    "Bowie fez Station to Station, que começa com som de trem. No ano seguinte, na faixa-título de Trans-Europe Express, o Kraftwerk contou que encontrou Bowie e Iggy Pop. O LCD Soundsystem ouviu os dois a vida inteira, e Sound of Silver mostra."),
  f("dusty-in-memphis lady-soul tapestry", "As canções da Carole King", "Repara em quem escreveu, não em quem canta.",
    "Carole King. Natural Woman, da Aretha, é dela com Gerry Goffin, e So Much Love, da Dusty, também. Em Tapestry ela enfim canta as próprias canções, Natural Woman inclusive."),
  f("adele-21 i-never-loved disintegration otis-blue", "A canção mudou de dono", "Duas canções aparecem duas vezes, com donos diferentes.",
    "Lovesong é do Cure, em Disintegration, e Adele cantou a versão dela em 21. Respect é de Otis Redding, em Otis Blue, e dois anos depois Aretha tomou a canção pra si."),
  f("mezzanine i-put-a-spell leonard-cohen grace", "Em volta do Jeff Buckley", "Três deles apontam pro quarto.",
    "Jeff Buckley. Hallelujah, a canção mais famosa de Grace, é de Leonard Cohen; Lilac Wine ele aprendeu com a versão de Nina Simone. E Elizabeth Fraser contou que pensava nele quando escreveu a letra de Teardrop, de Mezzanine."),
  f("cowboy-carter the-white-album red-headed jolene", "O country que a Beyoncé chamou", "Um disco recente convidou os mais velhos pra festa.",
    "COWBOY CARTER. Beyoncé canta Blackbird, dos Beatles, reescreve Jolene, de Dolly Parton, e chama a própria Dolly e Willie Nelson pra falar no disco."),
  f("raimundos sub-raca capital-acustico dois", "Brasília", "Todos saíram da mesma cidade, cada um por uma rua.",
    "Brasília. O forró-hardcore dos Raimundos, o rap da Ceilândia com o Câmbio Negro, e duas bandas que nasceram do mesmo grupo, o Aborto Elétrico: Capital Inicial e Legião Urbana."),
  f("heresia beneath-the-remains inri", "Belo Horizonte, a outra", "A cidade é a do Clube da Esquina, mas a esquina é outra.",
    "Belo Horizonte. A de Djonga, a do Sepultura e a do Sarcófago, que era liderado pelo primeiro vocalista do Sepultura."),
  f("da-lama selvagem cabeca-dinossauro divina-comedia", "O baixista dos Mutantes", "Um baixista largou o palco e foi pra mesa de som.",
    "Liminha. Tocou baixo nos Mutantes, em A Divina Comédia, e depois virou produtor: são dele Selvagem?, Cabeça Dinossauro e Da Lama ao Caos."),
  f("construcao os-mutantes tropicalia", "O maestro da Tropicália", "Escuta a orquestra: quem escreveu é o mesmo.",
    "Rogério Duprat. Os arranjos da Tropicália são dele: no disco coletivo e na estreia dos Mutantes. Em 1971 ele escreveu também a orquestra de Construção, do Chico."),
  f("amarelo falso-brilhante alucinacao", "Belchior em três vozes", "Um deles escreveu o que os outros cantam.",
    "Belchior. Emicida usou Sujeito de Sorte em AmarElo, Elis cantou Como Nossos Pais e Velha Roupa Colorida em Falso Brilhante, e Alucinação tem as três na voz dele."),
  f("esu refavela afro-sambas", "Os orixás", "Os nomes nas letras são mais antigos que o Brasil.",
    "Os orixás. Baco põe Exu no título, Gil canta a linhagem de Xangô em Babá Alapalá, e Baden e Vinicius fizeram os afro-sambas pra Ossanha, Xangô e Iemanjá."),
  f("preste-atencao raio-x maria-fumaca tim-maia-1971", "O baile black", "O rap lembra de uma festa que veio antes dele.",
    "Os bailes black dos anos 70. Thaíde e DJ Hum têm saudade deles em Senhor Tempo Bom, os Racionais usaram Tim Maia em Homem na Estrada, e a Banda Black Rio era o próprio baile."),
  f("batida-perfeita usuario pauls-boutique", "Da batida ao samba", "Um brasileiro em Los Angeles e um vocalista do Rio se encontram no meio.",
    "Marcelo D2 e Mario Caldato Jr. D2 cantava no Planet Hemp de Usuário; Caldato trabalhou com os Beastie Boys em Paul's Boutique. Juntos, fizeram À Procura da Batida Perfeita."),
  f("revelacao-olimpo deixa-a-vida fundo-de-quintal", "O quintal do Cacique de Ramos", "Tudo começou num quintal, numa quarta-feira.",
    "O Cacique de Ramos. Nas rodas de lá o Fundo de Quintal criou o pagode com tantã, banjo e repique de mão, e Zeca Pagodinho começou nas mesmas rodas. O Revelação é a geração que herdou esse jeito de tocar."),
  f("nx-zero charlie-brown mamonas", "O produtor dos Mamonas", "Três bandas que não se parecem, uma mesma mesa de som.",
    "Rick Bonadio. Produziu os Mamonas em 1995, o Charlie Brown Jr. em 1997 e o NX Zero em 2006."),
  f("songs-in-a-minor theatre-of-fate hounds-of-love angels-cry", "Beethoven e Kate Bush no metal", "Um pianista alemão e uma inglesa entram onde ninguém espera.",
    "A Sonata ao Luar, de Beethoven, abre o disco da Alicia Keys e vira metal no do Viper, com Andre Matos na voz. Depois, no Angra, Andre cantou Wuthering Heights, de Kate Bush, em Angels Cry."),
  f("korn tribalistas roots", "Duas pontas de Roots", "Dois deles não se conhecem, mas trabalharam no terceiro.",
    "Roots, do Sepultura. O produtor é Ross Robinson, o mesmo do primeiro disco do Korn, e na percussão está Carlinhos Brown, dos Tribalistas."),
  f("nation-of-millions reign-in-blood", "A guitarra do Slayer", "Uma guitarra pulou a cerca entre dois mundos.",
    "O Public Enemy usou um trecho de Angel of Death, do Slayer, em She Watch Channel Zero?!. Os dois discos saíram pela mesma gravadora, a Def Jam."),
  f("rubber-soul blonde-on-blonde", "Dylan e Beatles trocam cartas", "Uma valsa responde a outra.",
    "Dylan influenciou os Beatles, e John Lennon fez Norwegian Wood. No ano seguinte, em Blonde on Blonde, Dylan gravou 4th Time Around, que muita gente ouve como resposta: a mesma dança, o mesmo tipo de história."),
  f("is-this-it hunky-dory marquee-moon velvet-nico", "Os filhos do Velvet", "Um deles vendeu pouco e fez escola.",
    "O Velvet Underground. Bowie fez Queen Bitch em homenagem a eles, o Television cresceu na mesma Nova York, e os Strokes vivem sendo comparados aos dois."),
  f("leftism never-mind-the-bollocks", "Johnny Rotten foi pra pista", "O mesmo grito, com dezoito anos de diferença.",
    "John Lydon. O Johnny Rotten dos Sex Pistols é quem grita em Open Up, do Leftfield."),
  f("led-zeppelin-i talking-timbuktu king-delta", "O blues foi e voltou", "A mesma música atravessou um oceano, talvez duas vezes.",
    "O blues. Robert Johnson gravou no Texas nos anos 30, o Led Zeppelin aumentou o volume em Londres, e Ali Farka Touré, do Mali, dizia que aquilo tinha saído de lá."),
  f("mala-in-cuba siembra buena-vista", "Cuba", "Uma ilha está em todos, mesmo quando o disco é de outro lugar.",
    "Cuba. Mala levou o dubstep pra Havana, a salsa nova-iorquina de Siembra tem o son cubano na raiz, e o Buena Vista Social Club chamou os veteranos do son pra gravar."),
  f("vampire-weekend bridge graceland", "Paul Simon viaja", "Alguém saiu de Nova York com o ouvido aberto.",
    "Paul Simon. Depois do último disco com Garfunkel ele rodou o mundo e gravou Graceland com músicos sul-africanos. Vinte anos mais tarde, o Vampire Weekend apareceu com guitarras africanas, e todo mundo lembrou dele."),
  f("motomami untrue leyenda", "De onde a Rosalía tirou", "Uma delas ouve flamenco antigo e dubstep chuvoso.",
    "Rosalía. CANDY, de MOTOMAMI, usa Archangel, do Burial, que está em Untrue. E o flamenco ela descobriu ouvindo Camarón de la Isla."),
  f("graduation alive-2007", "Os robôs viraram sample", "Um refrão de robô mudou de casa.",
    "Stronger, do Kanye, é feita com Harder, Better, Faster, Stronger, do Daft Punk, que em Alive 2007 aparece emendada com Around the World."),
  f("for-emma goodbye-yellow-brick-road mbdtf", "Os convidados do Kanye", "Dois deles foram parar na casa do terceiro.",
    "My Beautiful Dark Twisted Fantasy. Bon Iver canta em Monster e em Lost in the World; Elton John está no meio da multidão de All of the Lights."),
  f("flower-boy james-blake blonde", "Em volta do Frank Ocean", "Um deles sumiu por anos, mas deixou a voz na casa dos outros.",
    "Frank Ocean. Ele canta em Flower Boy, do amigo Tyler, e James Blake trabalhou em Blonde."),
  f("lemonade fever-to-tell aquemini", "De onde a Beyoncé tirou", "Um verso e um naipe de metais mudaram de dono.",
    "Lemonade. Hold Up transforma um verso de Maps, dos Yeah Yeah Yeahs, e All Night usa os metais de SpottieOttieDopaliscious, do OutKast."),
  f("anti currents", "Rihanna escolhe o repertório", "Uma faixa está nos dois, quase igual.",
    "Rihanna gravou New Person, Same Old Mistakes, do Tame Impala, em ANTI. Mudou o título pra Same Ol' Mistakes e quase nada mais."),
  f("ctrl gkmc control", "Do Janet ao Ctrl", "O do meio liga os outros dois.",
    "Kendrick Lamar. Em Poetic Justice ele usa uma canção de Janet Jackson, e em Ctrl, da SZA, ele aparece como convidado. Janet já tinha feito o Control dela trinta e um anos antes."),
  f("house-of-balloons juju", "O pós-punk no quarto do Weeknd", "O refrão de um é a guitarra da banda do outro.",
    "House of Balloons, a faixa, é construída em cima de Happy House, de Siouxsie and the Banshees, a banda de Juju."),
  f("one-in-a-million supa-dupa-fly", "A dupla da Virgínia", "A mesma dupla de amigos, dos dois lados do vidro.",
    "Missy Elliott e Timbaland. Escreveram e produziram pra Aaliyah em One in a Million, e no ano seguinte fizeram o disco da Missy."),
  f("crazysexycool stankonia sign-o-the-times", "Atlanta canta Prince", "Uma canção que veio de Minneapolis e uma turma de produtores de Atlanta.",
    "O TLC está no meio: regravou If I Was Your Girlfriend, de Sign o' the Times, e fez Waterfalls com a Organized Noize, a turma que produzia o OutKast."),
  f("butterfly the-infamous purple-rain", "O telhado da Mariah", "Uma balada escondeu uma batida de rua e uma canção de cinema.",
    "Butterfly. The Roof é feita em cima de Shook Ones, Pt. II, do Mobb Deep, e The Beautiful Ones é de Prince, da trilha de Purple Rain."),
  f("dig-your-own-hole morning-glory", "Noel Gallagher na rave", "Um guitarrista de Manchester saiu escondido pra dançar.",
    "Noel Gallagher. Ele canta em Setting Sun, dos Chemical Brothers, um ano depois de Morning Glory."),
  f("white-pony loveless pornography", "O peso triste", "Um deles é filho dos outros dois.",
    "White Pony. O peso do Deftones com a parede de guitarras do shoegaze, que tem em Loveless o seu marco, e a escuridão de Pornography, do Cure: Chino Moreno conta que aprendeu a escrever letra ouvindo esse disco."),
  f("quatro-estacoes queen-is-dead unknown-pleasures", "A Inglaterra do Renato", "Um cantor de Brasília tinha os outros dois na estante.",
    "Renato Russo. Ele era fã declarado dos Smiths e do Joy Division, e o jeito de cantar e as guitarras da Legião conversam com os dois."),
  f("folklore carrie-lowell boxer", "A turma do The National", "Uma banda de irmãos emprestou gente pros outros.",
    "The National. Aaron Dessner, guitarrista da banda, fez folklore com Taylor Swift, e Sufjan Stevens toca piano em Boxer."),
  f("melodrama 1989 norman-rockwell", "O produtor das três", "Três vozes, um mesmo amigo no estúdio.",
    "Jack Antonoff. Fez Melodrama com Lorde, parte de 1989 com Taylor Swift e Norman Fucking Rockwell! com Lana Del Rey."),
  f("sos punisher 36-chambers", "Os convidados da SZA", "Um deles recebe os outros dois, e um já tinha morrido.",
    "SOS. Phoebe Bridgers canta em Ghost in the Machine, e a voz de Ol' Dirty Bastard, do Wu-Tang Clan, volta num sample em Forgiveless."),
  f("sour riot-paramore let-go", "De quem é good 4 u", "Três adolescentes com raiva, em três décadas.",
    "SOUR. good 4 u lembrou tanto Misery Business que os autores do Paramore ganharam crédito na canção. Antes das duas, Avril Lavigne já tinha posto a guitarra punk no rádio com Let Go."),
  f("violator man-machine folsom", "Jesus pessoal", "O do meio do tempo olha pra trás e é olhado de volta.",
    "O Depeche Mode. O synthpop deles vem do Kraftwerk, e em 2002 Johnny Cash gravou Personal Jesus só com violão e piano, como se fosse um hino antigo."),
  f("mr-morale post blue-lines", "Bristol", "Uma cidade inglesa que não é Londres nem Manchester.",
    "Bristol. O Massive Attack é de lá. Björk chamou Tricky e Nellee Hooper, da mesma turma, pra fazer Post. E a voz triste de Mother I Sober, do Kendrick, é de Beth Gibbons, do Portishead."),
  f("madvillainy since-i-left-you 3-feet-high", "Discos feitos de discos", "Quase nenhum instrumento foi tocado pra eles.",
    "Os três são feitos de outros discos. Prince Paul colou de tudo com o De La Soul, os Avalanches costuraram milhares de samples, e Madlib garimpou vinil no mundo inteiro pra MF DOOM."),
  f("london-calling expresso-2222 transa", "Londres", "A cidade está no título de um e na saudade dos outros.",
    "Londres. Era a casa do Clash e foi o exílio de Caetano e Gil: Transa foi gravado lá, e Expresso 2222 é Gil voltando pra casa."),
  f("808s rumours blood-on-the-tracks", "O fim de um amor", "Todos foram gravados logo depois da mesma coisa.",
    "O fim de um amor. Kanye tinha perdido a mãe e o noivado, dois casais do Fleetwood Mac se separavam dentro do estúdio, e o casamento de Dylan estava se desfazendo."),
  f("aguas-purificadoras amazing-grace love-supreme", "Música como oração", "Três jeitos de falar com o mesmo lugar.",
    "Os três são orações. O Diante do Trono gravou com a igreja cantando junto, Aretha voltou pro gospel em que cresceu, e Coltrane agradeceu a Deus com o sax."),
  f("am dirt paranoid", "Os netos do Sabbath", "O riff é lento, pesado e tem avô.",
    "Black Sabbath. Os riffs do Arctic Monkeys em AM e os do Alice in Chains em Dirt vêm da guitarra de Tony Iommi."),
  f("dangerous rust-in-peace appetite", "Slash e o produtor dele", "Um guitarrista e um produtor saíram do mesmo disco.",
    "Appetite for Destruction. Slash, o guitarrista, toca em Give In to Me, de Michael Jackson; Mike Clink, o produtor, foi fazer Rust in Peace com o Megadeth."),
  f("back-in-black powerslave remain-in-light", "Um estúdio nas Bahamas", "Tem praia do lado de fora, e ninguém conta.",
    "O Compass Point, nas Bahamas. O AC/DC, o Iron Maiden e os Talking Heads gravaram lá em poucos anos."),
  f("settle my-life nuyorican-soul", "O sol de Roy Ayers", "Um vibrafone e uma voz dão a volta em três discos.",
    "Mary J. Blige e Roy Ayers. O Disclosure refez F for You com Mary; a faixa My Life, dela, usa Everybody Loves the Sunshine, de Roy Ayers; e ele toca em Nuyorican Soul."),
  f("renaissance silentintroduction another-side", "Quem inventou a pista", "Uma festa enorme que começou em clubes pequenos.",
    "A house. Nasceu em Chicago, onde o Fingers Inc. fez Another Side, passou por Detroit com Moodymann e virou a festa de RENAISSANCE, que é uma homenagem a essa história."),
  f("nevermind october-rust after-the-gold-rush", "Neil Young, o padrinho", "Um cantor de violão tem filhos barulhentos.",
    "Neil Young. Ganhou o apelido de padrinho do grunge, a onda que Nevermind levou pro mundo, e o Type O Negative regravou Cinnamon Girl, dele, em October Rust."),
  f("urban-hang-suite love-deluxe", "O som do Sade", "O sax e a guitarra são da mesma pessoa.",
    "Stuart Matthewman. Guitarrista e saxofonista da banda Sade, ele também compôs e produziu com Maxwell em Urban Hang Suite."),
  f("no-na-orelha mulher-do-fim-do-mundo", "O baixo do Marcelo Cabral", "São Paulo, a mesma turma, quatro anos de distância.",
    "Marcelo Cabral. Ele produziu Nó na Orelha, do Criolo, com Daniel Ganjaman, e está na banda que Elza Soares chamou pra fazer A Mulher do Fim do Mundo."),
  f("future-nostalgia off-the-wall", "A pista volta a brilhar", "O título de um já entrega a saudade do outro.",
    "A disco. Off the Wall é de 1979, no auge dela, e quarenta anos depois Dua Lipa foi buscar esse baixo e esse brilho em Future Nostalgia."),
];

/** Quantos dias um fio parado ainda está correndo; mais que isso, esfriou e pode recomeçar com o que falta. */
const FIO_ESFRIA_DIAS = 8;

export interface FioDoLeitor extends Fio { id: string }

/** Um número do segredo: identifica o fio pra tela sem entregar o nome dele. */
const idDe = (texto: string) => { let h = 2166136261; for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(36); };

/** Os fios que cabem nos cadernos do leitor: só os discos que ele topa, e pelo menos dois. */
export function fiosDoLeitor(cadernos: readonly AlbumGenre[] = []): FioDoLeitor[] {
  return FIOS.flatMap((fio) => {
    const discos = fio.discos.filter((key) => { const album = classicByKey(key); return album && (!cadernos.length || cadernos.includes(album.genre)); });
    // com um disco a menos, a pista e o fecho falariam de quem não está: o fio vai inteiro ou não vai
    return discos.length === fio.discos.length ? [{ ...fio, id: idDe(fio.segredo) }] : [];
  });
}

/** O último dia em que cada disco saiu. */
export type Saidas = ReadonlyMap<string, string>;

/** O fio que está correndo: começou, falta disco e o último saiu há pouco. Com dois, o mais recente. */
export function fioCorrendo(fios: readonly FioDoLeitor[], saidas: Saidas, dayKey: string): { fio: FioDoLeitor; faltam: string[] } | null {
  let melhor: { fio: FioDoLeitor; faltam: string[]; ultima: string } | null = null;
  for (const fio of fios) {
    const faltam = fio.discos.filter((key) => !saidas.has(key));
    if (!faltam.length || faltam.length === fio.discos.length) continue;
    const ultima = fio.discos.map((key) => saidas.get(key) ?? "").sort().at(-1)!;
    if (daysBetween(ultima, dayKey) > FIO_ESFRIA_DIAS) continue;
    if (!melhor || ultima > melhor.ultima) melhor = { fio, faltam, ultima };
  }
  return melhor && { fio: melhor.fio, faltam: melhor.faltam };
}

/**
 * A pista já pode sair? Nunca no dia em que o fio abre, que entregaria o
 * primeiro disco: ela espera um ou dois dias, conforme o fio, pra ninguém
 * deduzir qual foi. Fio de dois discos é curto e espera um só.
 */
export function pistaNaRua(fio: FioDoLeitor, saidas: Saidas, dayKey: string): boolean {
  const abriu = fio.discos.flatMap((key) => saidas.get(key) ?? []).sort()[0];
  const espera = fio.discos.length > 2 && parseInt(fio.id, 36) % 2 ? 2 : 1;
  return !!abriu && daysBetween(abriu, dayKey) >= espera;
}
