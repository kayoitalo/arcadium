/*
 * O que o Clássico entrega pra tela: a folha do dia, o mês, a estante. É o
 * contrato entre o serviço e os componentes, por isso mora fora do serviço.
 */
import type { AlbumGenre, ClassicGenre, CollectionShelf } from "../domain/catalog";
import type { Favorita } from "../domain/favoritas";
import type { ResumoVoltas } from "../domain/voltas";
import type { Manchete } from "../domain/manchete";
import type { ClassicTrack, DayProgress } from "../domain/progress";
import type { ClassicStory } from "../domain/story";
import type { ClassicReview } from "../domain/review";
import type { EdicaoOriginal } from "../domain/edicoes-originais";

/** O Spotify da pessoa no Clássico: conta o disco, ou está ligado sem as permissões dele (reconectar). */
export type SpotifyConta = "conta" | "reconectar" | null;

/** A edição do catálogo usada pra contar o dia. */
export interface ClassicEdition {
  collectionId: string; albumName: string; artistName: string; artworkUrl: string | null; sourceUrl: string | null; tracks: ClassicTrack[];
}

export type AlbumState = "tacada" | "inteiro" | { heard: number; total: number } | null;

/**
 * O fio da semana na folha: correndo, só a pista e quantos discos; fechado, o
 * segredo inteiro. O que ainda corre nunca diz quais são os discos.
 */
export type FioNaFolha =
  | { id: string; estado: "correndo"; pista: string; discos: number; /** O disco desta folha é o último: terminando ele, o segredo abre. */ fechaHoje: boolean }
  | { id: string; estado: "fechado"; segredo: string; pista: string; fecho: string; discos: Array<{ albumKey: string; title: string; artist: string; artworkUrl: string | null; dayKey: string | null }> };

/** A folha do domingo: sem disco novo, a fita com uma faixa de cada disco da semana. */
export interface DomingoDaFita {
  dayKey: string; date: string;
  /** Primeiro os discos do fio que fechou, lado a lado; depois os soltos. */
  fita: Array<{
    dayKey: string; slot: number; albumKey: string; title: string; artist: string; artworkUrl: string | null;
    faixa: { i: number; nome: string; durationSec: number }; porque: string | null; favorita: boolean; doFio: boolean;
  }>;
  /** Os segredos que abriram nesta semana. */
  fios: Array<Extract<FioNaFolha, { estado: "fechado" }>>;
  /** Dá pra tocar a fita inteira no Spotify da pessoa. */
  toca: boolean;
}

export interface ClassicsView {
  today: {
    dayKey: string; date: string; editionNo: number;
    /** 0 é o disco do dia; 1 é a 2ª edição, o disco de amanhã puxado pra hoje. */
    slot: number;
    /** O disco do dia fechou e a 2ª edição ainda não saiu: dá pra puxar o de amanhã pra hoje. */
    podeSegunda: boolean;
    album: { key: string; title: string; artist: string; year: number; genre: string; genreKey: AlbumGenre; why: string };
    edition: ClassicEdition | null;
    progress: DayProgress;
    /** A faixa no ar; com o Spotify, a posição exata dela quando a folha leu. */
    playing: { index: number; track: string; progressMs: number | null } | null;
    /** O disco no Spotify: pra tocar, guardar e abrir lá. `saved` só com a conta ligada. */
    spotify: { uri: string; url: string; saved: boolean | null } | null;
    headline: Manchete;
    /** A matéria do disco, escrita à mão; só falta enquanto a edição não chegou. */
    story: ClassicStory | null;
    nextGenre: ClassicGenre;
    /** A nota do leitor pro disco de hoje, se já deu. */
    review: ClassicReview | null;
    /** As faixas que o leitor marcou como favoritas, com a anotação a lápis. */
    favoritas: Favorita[];
    /** As imagens da edição original no Cover Art Archive: verso, selo e a parte de dentro da capa dupla. */
    originais: EdicaoOriginal | null;
    /** O fio da semana, quando este dia tem um correndo ou foi o que fechou. */
    fio: FioNaFolha | null;
  };
  /** No domingo sem disco novo; aí `today` é a última edição da semana, só pra ler. */
  domingo: DomingoDaFita | null;
  /** A outra edição do dia: com a 2ª na folha, a 1ª, pra alternar entre os dois discos. */
  outra: ClassicsView["today"] | null;
  month: ClassicMonth;
  season: { streak: number; complete: number; tacadas: number };
  collections: Array<{ key: string; shelf: CollectionShelf; name: string; pct: number; complete: number; albums: Array<{ key: string; title: string; artworkUrl: string | null; state: AlbumState }> }>;
  past: Array<{ dayKey: string; slot: number; day: number; editionNo: number; albumKey: string; title: string; artworkUrl: string | null; headline: string; state: AlbumState; progress: number; rating: number | null }>;
  /** O próximo disco; com `segunda`, amanhã é o domingo da fita e ele só sai na segunda. */
  tomorrow: { genre: ClassicGenre; label: string; title: string; artist: string; segunda: boolean };
  updatedAt: string;
  /** O provedor não respondeu nesta leitura: a folha mostra só o que o banco já tinha. */
  liveDown: boolean;
  /** Os discos que já passaram e voltaram a tocar hoje: quantas faixas e se foi inteiro. */
  voltas: Array<{ albumKey: string; title: string; artworkUrl: string | null; faixas: number; inteiro: boolean }>;
  /** O Spotify da pessoa: conta o disco, pede pra reconectar, ou não está ligado. */
  spotify: SpotifyConta;
  /** Os cadernos que o leitor topa (o amigo escolhe no guia); vazio é todos. A mistura sorteia só entre eles. */
  cadernos: AlbumGenre[];
}

/**
 * Um mês do calendário: o disco de cada dia, e a 2ª edição como marca.
 * `hoje` é o dia de hoje do leitor; `primeiro`, o mês da primeira edição,
 * até onde dá pra voltar.
 */
export interface ClassicMonth {
  year: number; month: number; today: number; hoje: string; primeiro: string;
  days: Array<{
    day: number; dayKey: string; albumKey: string; title: string; artworkUrl: string | null; state: AlbumState; today: boolean; segunda: boolean;
    /** Pra tabela do mês, no verso do cartão: a nota que o leitor deu, os minutos do disco e o gênero. */
    rating: number | null; minutes: number; genre: string;
    /** A 2ª edição do dia, quando teve: o disco que o calendário mostra encostado no da 1ª. */
    outra: { slot: number; albumKey: string; title: string; artworkUrl: string | null; state: AlbumState } | null;
  }>;
}

/**
 * A estante do leitor: cada disco que já saiu no jornal, com o melhor estado
 * que ele chegou, a nota e a crítica; o de hoje; e a fila, os próximos discos
 * do calendário, ainda no celofane.
 */
export interface ClassicEstante {
  hoje: string;
  discos: Array<{
    key: string; title: string; artist: string; year: number; genre: string; collection: string | null;
    /** A duração do disco: pela edição quando ela já chegou; na fila, uma conta pelas faixas do catálogo. */
    minutes: number;
    artworkUrl: string | null;
    /** O verso da edição original, quando o Cover Art Archive tem. */
    verso: string | null;
    /** A parte de dentro da capa dupla, aberta: com ela, o disco abre na mão como o de verdade. */
    dentro: string | null;
    /** A metade da direita, quando a parte de dentro veio em duas fotos. */
    dentroDir: string | null;
    /** A edição original, como a ficha mostra; e a linha nossa do catálogo, que vai no encarte. */
    edicao: string | null; why: string;
    /** As faixas da edição que saiu no jornal, pro encarte do Arcadium; na fila, ainda nada. */
    faixas: ClassicTrack[] | null;
    state: AlbumState; rating: number | null; comment: string | null;
    /** A última vez que saiu no jornal: é por ela que a sala reouve o disco. */
    dia: { dayKey: string; slot: number; date: string } | null;
    lugar: "estante" | "hoje" | "fila";
    /** As voltas ao disco depois do dia dele: em quantos dias, quantas vezes inteiro. */
    voltas: ResumoVoltas | null;
    /** As faixas favoritas, com o nome de quando foram marcadas. */
    favoritas: Array<Favorita & { nome: string }>;
  }>;
}

/** Quanto do disco já foi ouvido, de 0 a 1: tacada e inteiro contam cheio. */
export const albumFraction = (state: AlbumState) => (state === "tacada" || state === "inteiro" ? 1 : state ? state.heard / Math.max(1, state.total) : 0);
