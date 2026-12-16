// Os discos do protótipo. As matérias (notas, as três, curiosidades) são as do app, escritas à mão;
// notas dadas, datas e críticas da estante são exemplos.

const t = (n, m, s, nota = "") => ({ n, d: m * 60 + s, nota });

export const ATIVOS = [
  {
    key: "dark-side", artista: "Pink Floyd", titulo: "The Dark Side of the Moon", ano: 1973, genero: "rock", gravadora: "Harvest", estudio: "Abbey Road, Londres",
    produtor: "Pink Floyd", engenheiro: "Alan Parsons", pal: ["#0c0c10", "#e6e0d4", "#7b3fa2", "#d9a441"], estilo: "nevoa",
    manchete: ["Um coração começa a bater, e ", "só para no fim", ""],
    fina: "Dez faixas que não param: o disco começa e termina com um coração batendo, e no meio fala de tempo, dinheiro, guerra e loucura.",
    abre: "Dez faixas que não param: o disco começa e termina com um coração batendo, e no meio fala de tempo, dinheiro, guerra e loucura. O Pink Floyd montou tudo como uma peça só, e é assim que ele pede pra ser ouvido. Tu vai perceber que uma faixa entra na outra sem pedir licença.",
    secoes: [
      ["Quem fez", "Roger Waters escreveu todas as letras, uma primeira vez na banda. Rick Wright trouxe os acordes mais bonitos do disco, Nick Mason montou as colagens de som, David Gilmour cantou e deu a guitarra. No estúdio, em Abbey Road, o engenheiro era um jovem Alan Parsons."],
      ["Como foi feito", "A banda tocou o repertório ao vivo durante meses antes de gravar, e foi lapidando no palco. No estúdio, entraram relógios, caixas registradoras recortadas em fita e um sintetizador que faz a correria de On the Run."],
    ],
    tres: { "Time": "pelo despertador que te acorda e pelo solo de Gilmour logo depois", "The Great Gig in the Sky": "pela voz de Clare Torry, improvisada sem uma palavra", "Money": "pela caixa registradora no ritmo de sete tempos" },
    curiosidades: [
      ["The Great Gig in the Sky", "A voz sem palavras é de Clare Torry, chamada pra uma sessão de uma tarde. Décadas depois ela foi à Justiça e passou a constar como coautora."],
      ["Time", "Os relógios foram gravados por Alan Parsons numa loja de antiguidades, pra outro projeto, antes do disco existir."],
      ["Us and Them", "Nasceu de uma peça que Rick Wright ofereceu pra trilha de Zabriskie Point, do Antonioni, e que o diretor recusou."],
      ["Eclipse", "A frase do fim, dizendo que não existe lado escuro da lua porque ela é toda escura, é do porteiro de Abbey Road, Gerry O'Driscoll."],
    ],
    faixas: [
      t("Speak to Me", 1, 8, "Repara no coração batendo: é o mesmo que fecha o disco. Em pouco mais de um minuto, a faixa resume tudo o que vem pela frente."),
      t("Breathe", 2, 49, "A guitarra deslizando é uma lap steel. A letra fala de correr a vida inteira sem chegar a lugar nenhum."),
      t("On the Run", 3, 45, "Tudo sai de um sintetizador pequeno, programado em sequência. Os passos, a respiração e o avião completam a ansiedade."),
      t("Time", 6, 53, "Os relógios todos de uma vez, depois uma introdução longa de bateria e baixo. A letra é sobre perceber tarde que os anos passaram."),
      t("The Great Gig in the Sky", 4, 44, "Piano de Rick Wright e a voz de Clare Torry fazendo o papel de uma letra que nunca foi escrita. É sobre a morte, sem dizer."),
      t("Money", 6, 23, "Conta os tempos: são sete, não quatro. Quando entra o solo de guitarra, a banda muda pra quatro e depois volta."),
      t("Us and Them", 7, 49, "Lenta, quase uma valsa, com o saxofone de Dick Parry. As vozes ecoam as palavras pela metade."),
      t("Any Colour You Like", 3, 26, "Instrumental, com o sintetizador e a guitarra conversando. O título vem de uma piada de vendedor: qualquer cor, desde que seja a que eu tenho."),
      t("Brain Damage", 3, 46, "O lunático na grama é uma lembrança de Syd Barrett, fundador da banda, que saiu de cena com a saúde mental em pedaços."),
      t("Eclipse", 2, 12, "Tudo o que tu viu, ouviu e tocou, numa lista que cresce até o fim. E aí o coração volta."),
    ],
  },
  {
    key: "kind-of-blue", artista: "Miles Davis", titulo: "Kind of Blue", ano: 1959, genero: "jazz", gravadora: "Columbia", estudio: "30th Street Studio, Nova York",
    produtor: "Teo Macero e Irving Townsend", engenheiro: "Fred Plaut", pal: ["#0f2a44", "#e8e4da", "#3d7bb0", "#c9b48a"], estilo: "luz",
    manchete: ["Cinco faixas, ", "quase nenhum ensaio", ""],
    fina: "Miles Davis levou só esboços pro estúdio e saiu com o disco de jazz mais vendido da história.",
    abre: "Cinco faixas, quase todas tocadas pela primeira vez na hora de gravar. Miles Davis levou só esboços pro estúdio, deixou os músicos improvisarem em cima de escalas em vez de sequências de acordes, e saiu com o disco de jazz mais vendido da história. Se tu nunca ouviu jazz, é por aqui que se começa.",
    secoes: [],
    tres: { "So What": "pelo diálogo entre o baixo e o resto da banda, que responde em duas notas", "Blue in Green": "pelo piano de Bill Evans, o momento mais quieto do disco", "All Blues": "pelo balanço em três tempos que parece uma onda" },
    curiosidades: [
      ["Freddie Freeloader", "Tem o nome de um conhecido de Miles na Filadélfia, famoso por aparecer em todo lugar sem pagar nada."],
      ["Blue in Green", "A autoria é disputada: Bill Evans sempre disse que a música era dele."],
      ["All Blues", "Por décadas, o lado A das cópias tocou um pouco mais rápido e mais agudo do que foi gravado, por causa de um gravador desregulado."],
    ],
    faixas: [
      t("So What", 9, 22, "O baixo pergunta, os sopros respondem 'so what'. Depois cada um faz seu solo, Miles primeiro."),
      t("Freddie Freeloader", 9, 46, "Um blues de verdade, mais tradicional. Wynton Kelly no piano, no lugar de Bill Evans."),
      t("Blue in Green", 5, 37, "Curta, lenta, com Miles de surdina. Repara no piano de Evans antes de cada sopro entrar."),
      t("All Blues", 11, 33, "Blues em compasso de três, com um riff que volta como maré."),
      t("Flamenco Sketches", 9, 26, "A mais livre: cada solista passa por cinco escalas no tempo que quiser. Fecha o disco em câmera lenta."),
    ],
  },
  {
    key: "acabou-chorare", artista: "Novos Baianos", titulo: "Acabou Chorare", ano: 1972, genero: "brasil", gravadora: "Som Livre", estudio: "Rio de Janeiro",
    produtor: "Eustáquio Sena", engenheiro: "", pal: ["#6d8db0", "#ece2c8", "#c8452e", "#2e3f52"], estilo: "sol",
    manchete: ["João Gilberto bate à porta e ", "o samba entra", ""],
    fina: "Guitarra elétrica, cavaquinho e samba como ninguém tinha feito, numa roda de amigos morando juntos.",
    abre: "Uma turma de baianos hippies, vivendo junta num apartamento no Rio, recebe a visita de João Gilberto. Ele escuta, toca, sugere sambas antigos e muda a cabeça da banda. Os Novos Baianos misturam guitarra elétrica, cavaquinho e samba como ninguém tinha feito.",
    secoes: [],
    tres: { "Brasil Pandeiro": "pelo samba antigo tocado com energia de rock", "Preta Pretinha": "pela canção de amor mais longa e mais cantada do disco", "Acabou Chorare": "pela delicadeza que lembra o próprio João Gilberto" },
    curiosidades: [
      ["Acabou Chorare", "O título vem de Bebel Gilberto, ainda pequena e morando no México: quando parava de chorar, misturava as línguas e dizia que tinha 'acabado chorare'."],
      ["Brasil Pandeiro", "É de Assis Valente, dos anos 40, e entrou no disco por sugestão de João Gilberto."],
    ],
    faixas: [
      t("Brasil Pandeiro", 3, 58, "Samba de Assis Valente que convida o Brasil inteiro a entrar na roda. Abre o disco com festa."),
      t("Preta Pretinha", 6, 39, "Moraes Moreira e Galvão. Uma canção de amor que vai se esticando, com o coro repetindo."),
      t("Tinindo Trincando", 2, 58, "Guitarra de Pepeu na frente, rock e frevo misturados."),
      t("Swing de Campo Grande", 2, 56),
      t("Acabou Chorare", 3, 34, "Moraes no violão, num estilo que deve tudo a João Gilberto. O título é de Bebel."),
      t("Mistério do Planeta", 3, 47, "A mais rock do disco, com uma letra que fala de quem a gente é."),
      t("A Menina Dança", 3, 35, "Baby Consuelo cantando leve, como numa brincadeira de roda."),
      t("Besta é Tu", 4, 21, "Samba debochado, com o coro provocando: besta é tu, se não viver esse mundo."),
      t("Um Bilhete pra Didi", 2, 58),
    ],
  },
];

// a estante: quem já fechou (com nota e data) e o que vem (lacrado)
const e = (key, artista, titulo, ano, genero, min, pal, estilo, colecao, nota, dia, critica) => ({ key, artista, titulo, ano, genero, min, pal, estilo, colecao, nota, dia, critica });
export const ESTANTE = [
  e("acabou-chorare", "Novos Baianos", "Acabou Chorare", 1972, "brasil", 37, ["#6d8db0", "#ece2c8", "#c8452e", "#2e3f52"], "sol", "O ano de 1972", 4, "01/12", "A roda inteira cabe no disco. Preta Pretinha ficou na cabeça o dia todo."),
  e("revolver", "The Beatles", "Revolver", 1966, "rock", 35, ["#efebe2", "#141414", "#8b8a85", "#d8d2c4"], "traco", "Os que ninguém discute", 5, "02/12", "Tomorrow Never Knows no fim parece de outro século. Que estúdio é esse."),
  e("rumours", "Fleetwood Mac", "Rumours", 1977, "rock", 39, ["#e8dbc2", "#2b2420", "#b08a5a", "#6b4c33"], "luz", "Os que ninguém discute", 4, "03/12", "Briga de casal com melodia perfeita. Dreams é a mais bonita."),
  e("velvet-nico", "The Velvet Underground", "The Velvet Underground & Nico", 1967, "rock", 48, ["#f3efe4", "#e8c22a", "#3d3d2a", "#c7a01c"], "traco", "Os que ninguém discute", 4, "04/12", "Venus in Furs me deixou desconfortável do jeito certo."),
  e("ok-computer", "Radiohead", "OK Computer", 1997, "rock", 53, ["#cddfe6", "#f6f6f1", "#2c4a5c", "#8aa7b4"], "nevoa", "Os que ninguém discute", 5, "05/12", "Ouvi de fone, no ônibus. Let Down no meio do trânsito foi demais."),
  e("london-calling", "The Clash", "London Calling", 1979, "rock", 65, ["#1a1a1a", "#e6a1b6", "#6db07a", "#f0ece2"], "traco", "Os que ninguém discute", 4, "06/12", "Dezenove faixas e nenhuma sobrando. Train in Vain escondida no fim."),
  e("kind-of-blue", "Miles Davis", "Kind of Blue", 1959, "jazz", 46, ["#0f2a44", "#e8e4da", "#3d7bb0", "#c9b48a"], "luz", "Miles Davis, do modal ao elétrico", 5, "07/12", "Blue in Green é o silêncio mais bonito que eu já ouvi num disco."),
  e("clube", "Milton Nascimento & Lô Borges", "Clube da Esquina", 1972, "brasil", 70, ["#b79a6c", "#5b4632", "#e8dcc2", "#7e8f6a"], "sol", "O ano de 1972", 5, "08/12", "Disco duplo que passou rápido. Tudo que você podia ser, chorei."),
  e("whats-going-on", "Marvin Gaye", "What's Going On", 1971, "soul", 35, ["#1f3a4e", "#8fb0c2", "#d9cdb4", "#4f6f80"], "chuva", "Os que ninguém discute", 5, "09/12", "Parece uma faixa só. A pergunta é de 1971 e continua valendo."),
  e("illmatic", "Nas", "Illmatic", 1994, "rap", 40, ["#5a4a38", "#d8c8a8", "#1d1a16", "#8f7656"], "luz", "Os que ninguém discute", 4, "10/12", "Curto e sem gordura. N.Y. State of Mind abre com tudo."),
  e("discovery", "Daft Punk", "Discovery", 2001, "eletronica", 61, ["#0b0b16", "#c9ccd8", "#3c63c8", "#e0b24a"], "nevoa", "Eletrônica que virou pop", 4, "11/12", "One More Time eu já conhecia, o resto foi surpresa boa."),
  e("thriller", "Michael Jackson", "Thriller", 1982, "pop", 42, ["#f2efe8", "#2a2a2a", "#c9b9a0", "#8a7a64"], "luz", "Os que ninguém discute", 4, "12/12", "Billie Jean com o fone alto. Ainda soa novo."),
  e("the-wall", "Pink Floyd", "The Wall", 1979, "rock", 81, ["#f2efe8", "#1b1b1b", "#b8b2a6", "#8a8378"], "tijolo", "Pink Floyd, de Dark Side a The Wall", 3, "13/12", "Longo demais pra mim. Comfortably Numb segura tudo."),
  e("love-supreme", "John Coltrane", "A Love Supreme", 1965, "jazz", 33, ["#121212", "#eae6dc", "#7a776f", "#3a3936"], "traco", "Os que ninguém discute", 5, "14/12", "Uma oração mesmo. Escutei no escuro."),
  e("songs-in-the-key", "Stevie Wonder", "Songs in the Key of Life", 1976, "soul", 105, ["#d9692b", "#f0c27a", "#3a1e10", "#9a3a1a"], "sol", "Os que ninguém discute", 5, "29/11", "Levei a tarde inteira. Sir Duke é felicidade pura."),
  e("tpab", "Kendrick Lamar", "To Pimp a Butterfly", 2015, "rap", 79, ["#1a1a1a", "#efece4", "#7d7466", "#b5a98f"], "chuva", "O rap que virou cânone", 5, "30/11", "Denso, precisa de mais uma volta. Alright é hino."),
  e("black-sabbath", "Black Sabbath", "Black Sabbath", 1970, "metal", 38, ["#2f3a1e", "#c46a2a", "#0e0f0b", "#6b7a3a"], "nevoa", "O peso", 4, "28/11", "A chuva no começo já dá medo. Inventaram tudo num dia."),
  e("ziggy", "David Bowie", "Ziggy Stardust", 1972, "rock", 38, ["#2a3c6e", "#e3c46a", "#0e1222", "#6a7fb0"], "chuva", "O ano de 1972", 4, "26/11", "Five Years abrindo é cinema."),
  e("wish-you-were-here", "Pink Floyd", "Wish You Were Here", 1975, "rock", 44, ["#9a9a96", "#d8822b", "#22211f", "#cfcac0"], "sol", "Pink Floyd, de Dark Side a The Wall", 5, "25/11", "Shine On abrindo e fechando. Saudade em forma de disco."),
  // o que vem: lacrados
  e("dark-side", "Pink Floyd", "The Dark Side of the Moon", 1973, "rock", 43, ["#0c0c10", "#e6e0d4", "#7b3fa2", "#d9a441"], "nevoa", "Pink Floyd, de Dark Side a The Wall", 0, "hoje", ""),
  e("animals", "Pink Floyd", "Animals", 1977, "rock", 41, ["#5f5a55", "#d9cfc0", "#b2462e", "#2c2a28"], "tijolo", "Pink Floyd, de Dark Side a The Wall", 0, "", ""),
  e("construcao", "Chico Buarque", "Construção", 1971, "brasil", 32, ["#c8bfae", "#2a2622", "#8a5a3a", "#e8e0d0"], "luz", "O ano de 1971", 0, "", ""),
  e("transa", "Caetano Veloso", "Transa", 1972, "brasil", 39, ["#d8c04a", "#1f1f1f", "#b8342a", "#efe6cc"], "sol", "O ano de 1972", 0, "", ""),
  e("blue", "Joni Mitchell", "Blue", 1971, "folk", 36, ["#1f3f66", "#d8e0e6", "#5c7fa6", "#0f1e33"], "chuva", "O ano de 1971", 0, "", ""),
];

export const NOTAS = ["fraco", "tem seus momentos", "bom", "ótimo", "obra-prima"];
export const GENERO = { rock: "rock", metal: "metal", pop: "pop", rap: "rap", eletronica: "eletrônica", brasil: "brasil", jazz: "jazz", soul: "soul e R&B", folk: "folk" };

export const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
export const dois = (n) => String(n).padStart(2, "0");
export const total = (fx) => fx.reduce((s, f) => s + f.d, 0);

// hue/sat/luz de um hex, pra ordenar por cor
export function hsl(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16) / 255, g = ((n >> 8) & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return [h, s, l];
}
