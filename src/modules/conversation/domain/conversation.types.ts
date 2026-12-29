import type { PeriodKey } from "@/modules/statistics/application/overview-service";

/*
 * A conversa: o que o amigo tem para contar, cada frase com a prova que
 * ela cita. Frase sem prova no banco não entra — a conversa é também a
 * checagem de fato das leituras da IA.
 */

export interface ConversationCover {
  url: string | null;
  title: string;
  artist: string;
}

/** Um lado de uma transição: a audição de verdade, com hora, capa e prévia. */
export interface TransitionSide {
  artist: string;
  track: string;
  genre: string | null;
  cover: ConversationCover;
  previewUrl: string | null;
  /** "31 ago · 21:19", no fuso de quem ouviu. */
  when: string;
}

/** Uma audição vizinha da transição: o que tocou antes e depois do salto. */
export interface ListeningStep {
  artist: string;
  track: string;
  when: string;
}

export interface RankRow {
  label: string;
  /** Artista da faixa ou do disco; vazio quando a linha já é o artista. */
  sub: string;
  plays: number;
}

interface DecadeBar {
  /** Primeiro ano da década: 1990, 2000… */
  decade: number;
  /** Fatia das audições com ano conhecido, em %. */
  share: number;
  plays: number;
}

/** O instante (ISO) da última audição que a prova data: a visita só vê a prova horas depois dele. */
type LastAt = string;

export type Evidence =
  | {
      kind: "transition";
      lastAt: LastAt;
      from: TransitionSide;
      to: TransitionSide;
      /** Minutos entre o início de uma e o da outra. */
      gapMinutes: number;
      /** Duas audições antes e duas depois: o salto dentro da sequência de verdade. */
      context: { before: ListeningStep[]; after: ListeningStep[] };
    }
  | {
      kind: "ranking";
      unit: "track" | "album" | "artist";
      rows: RankRow[];
      /** A linha que a frase cita — é nela que o amigo passa a régua. */
      focusIndex: number;
      /** Quanto a linha citada é de tudo que tocou na janela, em %. */
      share: number;
      /** A frase fala em porcentagem: a anotação dele mostra a fatia, não a distância para a segunda. */
      citesShare: boolean;
      cover: ConversationCover;
      previewUrl: string | null;
      previewTrack: string | null;
    }
  | {
      kind: "decades";
      bars: DecadeBar[];
      /** As décadas de que a frase fala. */
      focus: number[];
      /** Quanto elas somam, em %. */
      focusShare: number;
      /** Quanto das audições tem ano conhecido, em %: sem isso o retrato mente. */
      coverage: number;
    }
  | {
      kind: "loop";
      lastAt: LastAt;
      artist: string;
      track: string;
      /** Quantas vezes seguidas. */
      times: number;
      /** A hora de cada uma das vezes, na ordem em que tocaram. */
      plays: string[];
      cover: ConversationCover;
      previewUrl: string | null;
    }
  | {
      kind: "comeback";
      lastAt: LastAt;
      artist: string;
      /** O sumiço em palavras: "9 meses", "mais de 2 anos". */
      awayFor: string;
      /** A última audição antes do sumiço e a primeira da volta. */
      lastBefore: string;
      firstBack: string;
      /** Audições do artista na janela, depois da volta. */
      plays: number;
      cover: ConversationCover;
      previewUrl: string | null;
      previewTrack: string | null;
    }
  | {
      kind: "debut";
      lastAt: LastAt;
      artist: string;
      /** Audições do artista na janela, desde a primeira. */
      plays: number;
      /** A primeira audição da vida: quando foi e qual faixa. */
      firstAt: string;
      firstTrack: string;
      cover: ConversationCover;
      previewUrl: string | null;
      previewTrack: string | null;
    }
  | {
      kind: "night";
      lastAt: LastAt;
      /** De que hora a que hora, no relógio de quem ouviu: "01:12", "03:40". */
      from: string;
      to: string;
      plays: number;
      /** O começo da sessão, na ordem em que tocou. */
      steps: ListeningStep[];
      cover: ConversationCover;
      previewUrl: string | null;
      /** A faixa que a prévia toca: a citada na frase, que nem sempre abriu a noite. Ausente nas leituras antigas. */
      previewTrack?: string | null;
      previewArtist?: string;
    }
  | {
      kind: "binge";
      lastAt: LastAt;
      artist: string;
      plays: number;
      /** Tudo que tocou naquele dia, de qualquer artista. */
      dayTotal: number;
      /** "8 nov". */
      day: string;
      /** As faixas dele que mais tocaram naquele dia. */
      tracks: Array<{ track: string; plays: number }>;
      cover: ConversationCover;
      previewUrl: string | null;
      previewTrack: string | null;
    }
  | {
      /** Um disco do Clássico que voltou depois do dia dele. Esta fala é escrita aqui, não pela IA. */
      kind: "volta";
      lastAt: LastAt;
      album: string;
      artist: string;
      /** O dia em que ele foi o disco do dia: "8 dez". */
      saiuEm: string;
      dias: number;
      inteiro: boolean;
      /** Quantas faixas dele voltaram, de quantas. */
      faixas: number;
      total: number;
      /** Dias entre o dia dele e a primeira volta. */
      espera: number;
      /** Os dias em que voltou, em ordem: "24 dez" e quantas faixas tocaram. */
      voltas: Array<{ dia: string; faixas: number }>;
      /** As que mais voltaram, na ordem do disco; `voltas` diz em quais dos dias cada uma tocou. */
      tracks: Array<{ track: string; voltas: number[]; favorita: boolean }>;
      /** As estrelas que o leitor deu, de 1 a 5. */
      nota: number | null;
      cover: ConversationCover;
      previewUrl: string | null;
      previewTrack: string | null;
    }
  | {
      kind: "outlier";
      artist: string;
      /** O gênero dele, que não divide palavra com nenhum dos que dominam a janela. */
      genre: string;
      plays: number;
      /** Os gêneros que dominam a janela, com a fatia de cada um em %. */
      dominant: Array<{ genre: string; share: number }>;
      cover: ConversationCover;
      previewUrl: string | null;
      previewTrack: string | null;
    };

export type EvidenceKind = Evidence["kind"];

export interface ConversationMoment {
  editorialKey?: string;
  editorialVersion?: number;
  /** Estável entre visitas: é por ele que o "nada a ver" lembra do assunto. */
  key: string;
  period: PeriodKey;
  /** A janela, dita pelo amigo: "nesse último mês", "desde que eu te conheço". */
  window: string;
  headline: string;
  narrative: string;
  insight: string;
  closing: string | null;
  evidence: Evidence;
}

export interface ConversationView {
  quiet?: boolean;
  moments: ConversationMoment[];
  /** Há leitura sendo escrita agora: a tela avisa em vez de parecer vazia. */
  writing: boolean;
  /** Existe histórico? Sem ele a conversa nem começa. */
  hasHistory: boolean;
}
