import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { sameRecordingText } from "@/lib/music/recording-match";
import { ItunesCatalogAdapter } from "@/modules/enrichment/infrastructure/itunes-catalog-adapter";
import { activeHistorySource, historyProvider } from "@/modules/listening/application/history-source";
import { loadNowPlaying } from "@/modules/listening/application/now-playing";
import type { AlbumEditionProvider } from "@/modules/recommendations/domain/album-journey";
import { CLASSIC_GENRES, CLASSICS, COLLECTIONS, GENRE_LABEL, classicByKey, type AlbumGenre, type ClassicAlbum, type ClassicGenre, type CollectionShelf } from "../domain/catalog";
import { chaveDoDia, daysBetween, dayWindow, longDate, windowOf, type DayWindow } from "../domain/calendar";
import { favoritasDoDisco, limpaNotaFavorita, type Favorita } from "../domain/favoritas";
import { acharVoltas, juntarVoltas, lerVoltas, resumoVoltas, type DiscoPassado, type ResumoVoltas, type Volta } from "../domain/voltas";
import { pastManchete, todayHeadline, type Manchete } from "../domain/manchete";
import { CONTAGEM, dayProgress, emptyProgress, recontado, resultOf, trackIndex, type ClassicTrack, type DayProgress, type DayResult, type Listen } from "../domain/progress";
import type { ClassicStory } from "../domain/story";
import { manchetesDoDisco, materiaDoDisco } from "../domain/materias";
import { cleanReview, type ClassicReview } from "../domain/review";
import { edicaoOriginal, type EdicaoOriginal } from "../domain/edicoes-originais";
import { comSpotify, juntarOuvidas, pickSpotifyAlbum, readDaySpotify, spotifyOuvidas, type DaySpotify, type SpotifyAlbumCandidate, type SpotifyPlay } from "../domain/spotify";
import { cadernosValidos } from "../domain/guia";
import { getConnectionStatus } from "@/modules/spotify/application/spotify-connection";
import { spotifyAlbumsSaved, spotifyNowPlaying, spotifyRecentlyPlayed, spotifySearchAlbums, type SpotifyNowPlaying } from "@/modules/spotify/application/spotify-player";
import { isSpotifyCatalogConfigured } from "@/modules/spotify/infrastructure/spotify-catalog-token";

/** O Spotify da pessoa no Clássico: conta o disco, ou está ligado sem as permissões dele (reconectar). */
export type SpotifyConta = "conta" | "reconectar" | null;

/** O que o Clássico usa do Spotify; trocável nos testes. */
export interface ClassicSpotifyPort {
  /** Dá pra procurar disco no catálogo (as chaves do app estão configuradas)? */
  catalogo(): boolean;
  conta(userId: string): Promise<SpotifyConta>;
  procurar(title: string, artist: string): Promise<SpotifyAlbumCandidate[]>;
  recentes(userId: string): Promise<SpotifyPlay[] | null>;
  agora(userId: string): Promise<SpotifyNowPlaying | null>;
  /** Um por disco, na ordem pedida. */
  guardado(userId: string, uris: string[]): Promise<Array<boolean | null> | null>;
}

export const spotifyDoClassico: ClassicSpotifyPort = {
  catalogo: isSpotifyCatalogConfigured,
  async conta(userId) {
    const status = await getConnectionStatus(userId).catch(() => null);
    if (!status?.configured) return null;
    if (status.connected) return status.classicMissing ? "reconectar" : "conta";
    // a autorização caiu: a conexão continua lá, pedindo pra reconectar
    return status.reason && status.displayName ? "reconectar" : null;
  },
  procurar: spotifySearchAlbums,
  recentes: spotifyRecentlyPlayed,
  agora: spotifyNowPlaying,
  guardado: spotifyAlbumsSaved,
};

/** A edição do catálogo usada pra contar o dia. */
export interface ClassicEdition {
  collectionId: string; albumName: string; artistName: string; artworkUrl: string | null; sourceUrl: string | null; tracks: ClassicTrack[];
}

export type AlbumState = "tacada" | "inteiro" | { heard: number; total: number } | null;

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
  };
  /** A outra edição do dia: com a 2ª na folha, a 1ª, pra alternar entre os dois discos. */
  outra: ClassicsView["today"] | null;
  month: ClassicMonth;
  season: { streak: number; complete: number; tacadas: number };
  collections: Array<{ key: string; shelf: CollectionShelf; name: string; pct: number; complete: number; albums: Array<{ key: string; title: string; artworkUrl: string | null; state: AlbumState }> }>;
  past: Array<{ dayKey: string; slot: number; day: number; editionNo: number; albumKey: string; title: string; artworkUrl: string | null; headline: string; state: AlbumState; progress: number; rating: number | null }>;
  tomorrow: { genre: ClassicGenre; label: string; title: string; artist: string };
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

/** Um mês no formato AAAA-MM. */
export const isMonthKey = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
/** Um dia no formato AAAA-MM-DD. */
export const isDayKey = (value: string) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  // a data tem que existir: 31 de fevereiro não vira 3 de março
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

type Row = Awaited<ReturnType<typeof prisma.classicDay.findMany>>[number];

/** O que o Clássico lê da conta: o fuso e os cadernos escolhidos. */
const LEITOR = { timezone: true, classicCadernos: true } as const;
const cadernosDo = (user: { classicCadernos?: string[] } | null): AlbumGenre[] => cadernosValidos(user?.classicCadernos ?? []);

/** O caderno pedido, se o leitor topa ele; senão a mistura, que sorteia entre os que ele topa. */
export function noCaderno(genre: ClassicGenre, cadernos: readonly AlbumGenre[]): ClassicGenre {
  return genre === "mistura" || !cadernos.length || cadernos.includes(genre) ? genre : "mistura";
}

/** Os discos de um caderno; na mistura, de todos os cadernos que o leitor topa (sem escolha, todos). */
function poolDe(genre: ClassicGenre, cadernos: readonly AlbumGenre[] = []): ClassicAlbum[] {
  const caderno = noCaderno(genre, cadernos);
  return CLASSICS.filter((album) => (caderno === "mistura" ? !cadernos.length || cadernos.includes(album.genre) : album.genre === caderno));
}

const editionOf = (row: Row): ClassicEdition | null => (row.edition && typeof row.edition === "object" ? (row.edition as unknown as ClassicEdition) : null);
const resultFrom = (row: Row): DayResult | null => (row.result && typeof row.result === "object" ? (row.result as unknown as DayResult) : null);
const stateOf = (result: DayResult | null): AlbumState =>
  !result || result.heard === 0 ? null : result.tacada ? "tacada" : result.complete ? "inteiro" : { heard: result.heard, total: result.total };
const rank = (state: AlbumState) => (state === "tacada" ? 3 : state === "inteiro" ? 2 : state ? 1 + state.heard / Math.max(1, state.total) / 2 : 0);
const fraction = (state: AlbumState) => (state === "tacada" || state === "inteiro" ? 1 : state ? state.heard / Math.max(1, state.total) : 0);
export const isGenre = (value: unknown): value is ClassicGenre => typeof value === "string" && (CLASSIC_GENRES as readonly string[]).includes(value);

/** Título de outro disco com o mesmo nome: remixado, ao vivo, tributo, karaokê. */
const anoDe = (date: string | null) => (date ? Number(date.slice(0, 4)) : null);
const OUTRO_DISCO = /\b(remix(es|ed)?|reworks?|live|ao vivo|en vivo|tribute|tributo|karaoke|instrumentals?|covers?)\b/i;
/** Num disco ao vivo, "(Ao Vivo)" é o próprio disco; remix e tributo continuam sendo outro. */
const OUTRO_SEM_VIVO = /\b(remix(es|ed)?|reworks?|tribute|tributo|karaoke|instrumentals?|covers?)\b/i;

/** Quantos dias um disco que ficou na banca espera pra ganhar a segunda chance. */
export const REPESCAGEM_DIAS = 7;

/** Quantas edições a mais um dia pode ter: uma, a 2ª edição. */
export const MAX_SLOT = 1;

/** Um dia da história do leitor: o disco e, se o dia já fechou, quantas faixas foram ouvidas. */
export interface PickHistory { albumKey: string; dayKey: string; heard?: number | null }

/**
 * Os discos que ficaram na banca e merecem voltar: saíram uma vez só, ninguém
 * ouviu uma faixa sequer, e já faz uma semana. Uma chance só: se ficar na
 * banca de novo, vai pro fim da estante como qualquer outro.
 */
export function repescagens(history: PickHistory[], todayKey: string): string[] {
  const byAlbum = new Map<string, PickHistory[]>();
  for (const row of history) byAlbum.set(row.albumKey, [...(byAlbum.get(row.albumKey) ?? []), row]);
  return [...byAlbum].filter(([, rows]) => rows.length === 1 && rows[0].heard === 0 && daysBetween(rows[0].dayKey, todayKey) >= REPESCAGEM_DIAS)
    .sort(([, x], [, y]) => x[0].dayKey.localeCompare(y[0].dayKey)).map(([key]) => key);
}

/**
 * O próximo disco do caderno. Primeiro a repescagem, o disco que ficou na
 * banca há uma semana; depois o primeiro que ainda não saiu. Na mistura, sem
 * repetir o caderno da véspera. Acabou a estante, volta o mais antigo.
 */
export function pickAlbum(genre: ClassicGenre, history: PickHistory[], previousGenre: string | null, todayKey?: string, cadernos: readonly AlbumGenre[] = []): ClassicAlbum {
  const pool = poolDe(genre, cadernos);
  genre = noCaderno(genre, cadernos);
  const lastUsed = new Map<string, string>();
  for (const row of history) if ((lastUsed.get(row.albumKey) ?? "") < row.dayKey) lastUsed.set(row.albumKey, row.dayKey);
  const fresh = pool.filter((album) => !lastUsed.has(album.key));
  const segunda = todayKey ? repescagens(history, todayKey).map(classicByKey).filter((album): album is ClassicAlbum => !!album && pool.includes(album)) : [];
  const rest = fresh.length ? fresh : [...pool].sort((x, y) => (lastUsed.get(x.key) ?? "").localeCompare(lastUsed.get(y.key) ?? ""));
  const candidates = [...segunda, ...rest];
  return (genre === "mistura" && candidates.find((album) => album.genre !== previousGenre)) || candidates[0];
}

/**
 * O disco de amanhã: o mesmo que a folha anuncia em "amanhã nas bancas" e que
 * a 2ª edição puxa pra hoje, então o leitor leva exatamente o que viu.
 */
export function proximoDisco(history: PickHistory[], nextGenre: ClassicGenre, currentGenre: string | null, todayKey: string, cadernos: readonly AlbumGenre[] = []): ClassicAlbum {
  return pickAlbum(nextGenre, history, currentGenre, shiftDay(todayKey, 1), cadernos);
}

/** A sequência: dias seguidos com algum disco começado, contando a 2ª edição; hoje ainda sem nada não quebra. */
export function sequencia(days: Array<{ dayKey: string; heard: number }>, todayKey: string): number {
  const heardOn = new Set(days.filter((day) => day.heard > 0).map((day) => day.dayKey));
  let streak = 0, cursor = heardOn.has(todayKey) ? todayKey : shiftDay(todayKey, -1);
  while (heardOn.has(cursor)) { streak++; cursor = shiftDay(cursor, -1); }
  return streak;
}

/**
 * As audições de um dia com duas edições: a 1ª conta até a 2ª sair, e é assim
 * que o placar dela fica congelado; a 2ª conta depois da faixa que fechou a 1ª,
 * pra valer quem já começou o disco de amanhã antes de apertar o botão.
 */
export function partirAudicoes(listens: Listen[], segundaSaiu: number, primeiraFechou: number | null): { primeira: Listen[]; segunda: Listen[] } {
  const inicio = primeiraFechou ?? segundaSaiu;
  return { primeira: listens.filter((listen) => listen.at < segundaSaiu), segunda: listens.filter((listen) => listen.at > inicio) };
}

/** Um disco que ainda não saiu, ao acaso; no caderno pedido, ou em qualquer um na mistura. */
export function sortear(genre: ClassicGenre, used: Set<string>, random: () => number = Math.random, cadernos: readonly AlbumGenre[] = []): ClassicAlbum | null {
  const pool = poolDe(genre, cadernos).filter((album) => !used.has(album.key));
  return pool.length ? pool[Math.min(pool.length - 1, Math.floor(random() * pool.length))] : null;
}

/** Um dia que acabou há menos que isso fecha com a leitura do provedor junto; mais velho, o banco já tem tudo. */
const CLOSE_WITH_LIVE_MS = 3 * 86_400_000;
const liveCache = new Map<string, { at: number; key: string; listens: Listen[] }>();
const LIVE_MS = 10_000;
/** Quanto a folha espera o provedor responder antes de seguir com o banco. */
const LIVE_PRAZO_MS = 12_000;

/** A promessa, ou um erro se ela passar do prazo. */
function comPrazo<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("O provedor não respondeu a tempo")), ms); });
  return Promise.race([promise, prazo]).finally(() => clearTimeout(timer));
}

export class ClassicsService {
  constructor(
    private catalog: AlbumEditionProvider & Partial<Pick<ItunesCatalogAdapter, "artistEditions">> = new ItunesCatalogAdapter(),
    private spotify: ClassicSpotifyPort = spotifyDoClassico,
    /** false na visita: a folha sai sem a conta do Spotify do dono e sem o que toca agora. */
    private aoVivo = true,
    /**
     * O amigo convidado: sem histórico de escuta, as audições são o "ouvi"
     * marcado à mão; nenhum provedor por conta dele (nem histórico, nem
     * Spotify, nem o que toca agora). A edição vem guardada da jornada do dono
     * quando já saiu lá; só falta dela vai ao catálogo que a rota passar.
     */
    private amigo = false,
  ) {
    if (amigo) this.aoVivo = false;
    if (!this.aoVivo) this.spotify = { ...spotify, conta: async () => null };
    if (amigo) this.spotify = { ...this.spotify, catalogo: () => false };
  }

  async view(userId: string, now = new Date()): Promise<ClassicsView> {
    // o que não depende de nada sai junto: cada ida ao banco ou ao Spotify em fila somava na espera da folha
    const [user, conta] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: LEITOR }),
      this.spotify.conta(userId).catch(() => null),
    ]);
    const window = dayWindow(now, user?.timezone);
    // as tocadas do Spotify, lidas uma vez: primeiro entram nos dias que ainda não fecharam, senão um dia fecharia sem as últimas delas
    const plays = conta === "conta" ? await this.spotify.recentes(userId).catch(() => null) : null;
    await this.guardarAbertos(userId, plays, window.dayKey);
    // fecha os dias passados antes de escolher o de hoje: a repescagem precisa saber o que ficou na banca
    await this.closePastDays(userId, window.dayKey);
    // a edição que está na folha: a 2ª, se já saiu; senão, o disco do dia; com o disco achado no Spotify
    let today = await this.ensureSpotifyAlbum(await this.currentEdition(userId, window.dayKey, window.timezone));
    const [rows, reviewRows, favoritas] = await Promise.all([
      prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] }),
      prisma.classicReview.findMany({ where: { userId } }),
      this.favoritasDe(userId),
    ]);
    const reviews = new Map(reviewRows.map((review) => [review.albumKey, { rating: review.rating, comment: review.comment }]));

    const editionNo = (row: Row) => rows.findIndex((other) => other.id === row.id) + 1;
    const cadernos = cadernosDo(user);
    const nextGenre: ClassicGenre = noCaderno(isGenre(today.nextGenre) ? today.nextGenre : "mistura", cadernos);
    // com a 2ª edição na folha, a 1ª continua à mão: o leitor alterna entre as duas
    let primeira = today.slot > 0 ? rows.find((row) => row.dayKey === today.dayKey && row.slot === 0) ?? null : null;

    // as audições do dia e o que toca agora, lidos uma vez pras duas edições
    // as duas edições de hoje numa chamada só: cada aba mostra se o disco dela já está na biblioteca (sai junto com as audições)
    const uris = [...new Set([today, primeira].flatMap((row) => (row && readDaySpotify(row.spotify)?.uri) || []))];
    const lendoGuardado = conta === "conta" && uris.length ? this.spotify.guardado(userId, uris).catch(() => null) : Promise.resolve(null);
    let listens: Listen[] = [], hist: Listen[] = [], liveDown = false;
    let tocando: { artist: string; track: string } | null = null, agora: SpotifyNowPlaying | null = null;
    if (editionOf(today) || (primeira && editionOf(primeira))) {
      const [read, lidoAgora] = await Promise.all([
        this.dayListens(userId, window.start, window.end),
        conta === "conta" ? this.spotify.agora(userId).catch(() => null) : Promise.resolve(null),
      ]);
      // com as tocadas do Spotify à mão, o histórico fora do ar não deixa a folha sem sinal
      listens = read.listens; hist = read.listens; liveDown = !read.liveOk && plays === null;
      // com o Spotify contando: as tocadas de lá entram no dia de cada edição, e o que toca agora vem de lá, com a posição
      if (conta === "conta") {
        [today, primeira] = await Promise.all([
          this.guardarOuvidas(today, plays, window.start, window.end),
          primeira ? this.guardarOuvidas(primeira, plays, window.start, window.end) : Promise.resolve(null),
        ]);
        agora = lidoAgora;
      }
      listens = comOuvidas(listens, [today, primeira]);
      tocando = agora ?? (this.aoVivo ? await loadNowPlaying(userId).catch(() => null) : null);
    }
    // as voltas andam junto com o resto da folha: uma falha aqui não derruba a folha, só deixa a nota de fora
    const voltando = this.guardarVoltas(userId, rows, hist, plays, window, now).catch(() => []);
    const lidos = await lendoGuardado;
    const guardado = new Map(uris.map((uri, i) => [uri, lidos?.[i] ?? null]));

    // com duas edições, cada uma conta as suas audições: a 1ª não muda depois de congelada
    const partes = primeira ? partir(primeira, today, listens) : null;
    const montar = (row: Row): ClassicsView["today"] => {
      const album = classicByKey(row.albumKey) ?? CLASSICS[0];
      const edition = editionOf(row);
      const artists = edition ? [album.artist, edition.artistName] : [album.artist];
      const ouvidas = !partes ? listens : row.slot > 0 ? partes.segunda : partes.primeira;
      const progress = edition ? dayProgress(edition.tracks, artists, ouvidas) : emptyProgress();
      const daySpotify = readDaySpotify(row.spotify);
      // pausado no Spotify não está no ar
      const index = edition && tocando && (!agora || agora.isPlaying) ? indiceNoAr(edition.tracks, artists, tocando, agora, daySpotify?.albumId ?? null) : -1;
      const playing = edition && index >= 0 ? { index, track: edition.tracks[index].name, progressMs: agora?.progressMs ?? null } : null;
      const link = spotifyLink(row);
      const spotify = link ? { ...link, saved: guardado.get(link.uri) ?? null } : null;
      const story = edition ? materiaDoDisco(album.key, edition.tracks) : null;
      const segunda = rows.some((other) => other.id !== row.id && other.albumKey === row.albumKey && other.dayKey < row.dayKey);
      const headline = edition ? todayHeadline({ title: album.title, tracks: edition.tracks, progress, playing: playing?.index ?? -1, segunda, proprias: manchetesDoDisco(album.key), edicao2: row.slot > 0 })
        : { chapeu: row.slot > 0 ? "2ª edição" : "hoje nas bancas", h: `${album.title} chega *hoje*`, fina: "A edição está saindo da gráfica: a ordem das faixas chega em instantes.", extra: false };
      return {
        dayKey: row.dayKey, date: longDate(row.dayKey), editionNo: editionNo(row),
        slot: row.slot, podeSegunda: Boolean(edition) && row.id === today.id && row.slot < MAX_SLOT && progress.complete,
        album: albumOf(album), edition, progress, playing, spotify, headline,
        story, nextGenre, review: reviews.get(album.key) ?? null, originais: edicaoOriginal(album.key),
        favoritas: favoritasDoDisco(favoritas.get(album.key) ?? [], edition?.tracks.length ?? 0),
      };
    };
    const atual = montar(today);
    const album = classicByKey(today.albumKey) ?? CLASSICS[0];
    const todayResult = atual.edition ? resultOf(atual.progress, atual.edition.tracks.length) : null;

    const resultFor = (row: Row) => (row.id === today.id ? todayResult : resultFrom(row));

    const month = monthOf(rows, window.dayKey.slice(0, 7), window.dayKey, resultFor, rows[0]?.dayKey ?? null, new Map([...reviews].map(([key, review]) => [key, review.rating])));

    const streak = sequencia(rows.map((row) => ({ dayKey: row.dayKey, heard: resultFor(row)?.heard ?? 0 })), window.dayKey);
    const results = rows.map(resultFor);
    const season = { streak, complete: results.filter((r) => r?.complete).length, tacadas: results.filter((r) => r?.tacada).length };

    const best = new Map<string, { state: AlbumState; artworkUrl: string | null }>();
    for (const row of rows) {
      const state = stateOf(resultFor(row)), seen = best.get(row.albumKey);
      if (!seen || rank(state) > rank(seen.state)) best.set(row.albumKey, { state, artworkUrl: editionOf(row)?.artworkUrl ?? seen?.artworkUrl ?? null });
    }
    const collections = COLLECTIONS.map((collection) => {
      const albums = collection.albums.map((key) => ({ key, title: classicByKey(key)?.title ?? key, artworkUrl: best.get(key)?.artworkUrl ?? null, state: best.get(key)?.state ?? null }));
      return { key: collection.key, shelf: collection.shelf, name: collection.name, albums,
        pct: Math.round((albums.reduce((sum, item) => sum + fraction(item.state), 0) / albums.length) * 100),
        complete: albums.filter((item) => item.state === "tacada" || item.state === "inteiro").length };
    }).sort((x, y) => y.pct - x.pct || y.complete - x.complete);

    // as edições de hoje vão pra pilha pela folha, que sabe qual delas está aberta
    const past = rows.filter((row) => row.dayKey !== window.dayKey).slice(-5).map((row) => {
      const result = resultFrom(row), title = classicByKey(row.albumKey)?.title ?? row.albumKey;
      const manchete = pastManchete(title, result, manchetesDoDisco(row.albumKey)).h.replace(/\*/g, "");
      return { dayKey: row.dayKey, slot: row.slot, day: Number(row.dayKey.slice(8)), editionNo: editionNo(row), albumKey: row.albumKey, title,
        artworkUrl: editionOf(row)?.artworkUrl ?? null, headline: manchete, state: stateOf(result), progress: result ? result.heard / Math.max(1, result.total) : 0, rating: reviews.get(row.albumKey)?.rating ?? null };
    });

    const next = proximoDisco(historyOf(rows), nextGenre, album.genre, window.dayKey, cadernos);
    const voltas = await voltando;

    return {
      today: atual,
      outra: primeira ? montar(primeira) : null,
      month,
      season, collections, past,
      tomorrow: { genre: nextGenre, label: GENRE_LABEL[nextGenre], title: next.title, artist: next.artist },
      updatedAt: new Date().toISOString(),
      liveDown,
      spotify: conta,
      voltas,
      cadernos,
    };
  }

  /**
   * O que toca agora no Spotify, contra o disco que está na folha: a faixa e a
   * posição. É o que a folha pergunta a cada 20 s com a aba à vista, sem
   * reimprimir o jornal; null quando nada do disco toca.
   */
  async noAr(userId: string, slot?: number, now = new Date(), dia?: string): Promise<{ dayKey: string; slot: number; index: number; progressMs: number } | null> {
    if (await this.spotify.conta(userId).catch(() => null) !== "conta") return null;
    const row = await this.edicaoDeHoje(userId, slot, now, dia);
    const edition = row && editionOf(row), album = row && classicByKey(row.albumKey);
    if (!row || !edition || !album) return null;
    // uma falha ao ler o Spotify sobe: quem pergunta precisa distinguir "não deu pra ler" de "nada toca"
    const agora = await this.spotify.agora(userId);
    if (!agora?.isPlaying) return null;
    const index = indiceNoAr(edition.tracks, [album.artist, edition.artistName], agora, agora, readDaySpotify(row.spotify)?.albumId ?? null);
    return index >= 0 ? { dayKey: row.dayKey, slot: row.slot, index, progressMs: agora.progressMs } : null;
  }

  /** O disco de uma edição de hoje no Spotify (a aberta na folha; sem dizer qual, a mais nova), com as faixas da edição: pra tocar e guardar. Com `dia`, um disco que já passou, pra reouvir na sala. */
  async discoNoSpotify(userId: string, slot?: number, now = new Date(), dia?: string): Promise<{ uri: string; url: string; faixas: string[] } | null> {
    const row = await this.edicaoDeHoje(userId, slot, now, dia);
    const spotify = row ? readDaySpotify((await this.ensureSpotifyAlbum(row)).spotify) : null;
    return row && spotify?.uri && spotify.url ? { uri: spotify.uri, url: spotify.url, faixas: (editionOf(row)?.tracks ?? []).map((t) => t.name) } : null;
  }

  /** Uma edição de hoje: a do slot pedido, ou a mais nova. Com `dia`, uma edição que já passou; o futuro não abre. */
  private async edicaoDeHoje(userId: string, slot: number | undefined, now: Date, dia?: string): Promise<Row | null> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    if (dia !== undefined && (!isDayKey(dia) || dia > window.dayKey)) return null;
    return prisma.classicDay.findFirst({ where: { userId, dayKey: dia ?? window.dayKey, ...(slot === undefined ? {} : { slot }) }, orderBy: { slot: "desc" } });
  }

  /**
   * O disco do dia no Spotify, procurado uma vez pelo catálogo (sem precisar
   * da conta da pessoa). Não achou, fica marcado como não achado; o Spotify
   * fora do ar, tenta na próxima visita.
   */
  private async ensureSpotifyAlbum(row: Row): Promise<Row> {
    const antes = readDaySpotify(row.spotify);
    if (antes?.procurado || !this.spotify.catalogo()) return row;
    const album = classicByKey(row.albumKey);
    if (!album) return row;
    const hits = await this.spotify.procurar(album.title, album.artist).catch(() => null);
    if (!hits) return row;
    const hit = pickSpotifyAlbum(hits, album);
    // as ouvidas que já chegaram (de uma visita em que a busca falhou) ficam
    const value: DaySpotify = { albumId: hit?.id ?? null, uri: hit?.uri ?? null, url: hit?.url ?? null, ouvidas: antes?.ouvidas ?? [], procurado: true };
    const saved = await prisma.classicDay.updateMany({ where: { id: row.id, albumKey: row.albumKey, updatedAt: row.updatedAt }, data: { spotify: value as unknown as Prisma.InputJsonValue } });
    // a linha mudou no meio (outra visita guardou ouvidas): fica pra próxima, sem apagar o que ela gravou
    return saved.count ? { ...row, spotify: value as unknown as Row["spotify"] } : row;
  }

  /**
   * As tocadas do Spotify que são faixas do disco desta edição, guardadas no
   * dia (índice e hora): o Spotify só entrega as últimas 50, e o dia precisa
   * delas até fechar.
   */
  private async guardarOuvidas(row: Row, plays: SpotifyPlay[] | null, start: Date, end: Date): Promise<Row> {
    if (!plays?.length) return row;
    const doDia = plays.filter((play) => play.at >= start.getTime() / 1000 - 600 && play.at < end.getTime() / 1000);
    if (!doDia.length) return row;
    // junta com o que está no banco agora, não com o que esta visita leu antes: duas visitas ao mesmo tempo não apagam as ouvidas uma da outra
    for (let tentativa = 0; tentativa < 3; tentativa++) {
      const atual = await prisma.classicDay.findUnique({ where: { id: row.id } });
      // o dia trocou de disco no meio: as ouvidas do anterior não passam pro novo
      if (!atual || atual.albumKey !== row.albumKey) return atual ?? row;
      // a busca do disco falhou até aqui: as ouvidas não esperam por ela, contam pelo nome e o disco é procurado depois
      const spotify = readDaySpotify(atual.spotify) ?? { albumId: null, uri: null, url: null, ouvidas: [], procurado: false };
      const edition = editionOf(atual), album = classicByKey(atual.albumKey);
      if (!edition || !album) return atual;
      const ouvidas = juntarOuvidas(spotify.ouvidas, spotifyOuvidas(doDia, edition.tracks, [album.artist, edition.artistName], spotify.albumId));
      if (ouvidas.length === spotify.ouvidas.length) return atual;
      // desconectou no meio da visita: nada do Spotify volta pro dia
      if (!await prisma.providerConnection.findFirst({ where: { userId: atual.userId, provider: "spotify" }, select: { id: true } })) return atual;
      const value: DaySpotify = { ...spotify, ouvidas };
      // só grava sobre a linha que leu: mudou nesse meio tempo (outra visita, desconectar), lê de novo
      const saved = await prisma.classicDay.updateMany({ where: { id: atual.id, albumKey: atual.albumKey, updatedAt: atual.updatedAt }, data: { spotify: value as unknown as Prisma.InputJsonValue } });
      if (saved.count) return { ...atual, spotify: value as unknown as Row["spotify"] };
    }
    return row;
  }

  /** As tocadas do Spotify nos dias que passaram e ainda não fecharam: entram antes de fechar a conta deles. */
  private async guardarAbertos(userId: string, plays: SpotifyPlay[] | null, todayKey: string) {
    if (!plays?.length) return;
    const abertos = await prisma.classicDay.findMany({ where: { userId, result: { equals: Prisma.DbNull }, dayKey: { lt: todayKey } } });
    for (const row of abertos) {
      const { start, end } = windowOf(row.dayKey, row.timezone);
      await this.guardarOuvidas(row, plays, start, end);
    }
  }

  /** O histórico de hoje de uma edição com as tocadas do Spotify de agora, guardadas antes: pra decidir sem perder o que acabou de tocar. */
  private async comSpotifyAgora(userId: string, row: Row, start: Date, end: Date, listens: Listen[]): Promise<Listen[]> {
    if (await this.spotify.conta(userId).catch(() => null) === "conta") row = await this.guardarOuvidas(row, await this.spotify.recentes(userId).catch(() => null), start, end);
    return comOuvidas(listens, [row]);
  }

  /** O caderno de amanhã: vale pras duas edições do dia, o amanhã é um só. */
  async chooseGenre(userId: string, genre: ClassicGenre) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    // um caderno que o leitor deixou de fora no guia não entra pela porta dos fundos
    if (noCaderno(genre, cadernosDo(user)) !== genre) return false;
    const window = dayWindow(new Date(), user?.timezone);
    await this.ensureToday(userId, window.dayKey, window.timezone);
    await prisma.classicDay.updateMany({ where: { userId, dayKey: window.dayKey }, data: { nextGenre: genre } });
    return true;
  }

  /**
   * A 2ª edição: o disco de amanhã puxado pra hoje. Só depois que o disco do
   * dia fechou, e uma por dia. A 1ª edição fecha a conta na hora, com o placar
   * de quando a 2ª saiu.
   */
  async segundaEdicao(userId: string, now = new Date()) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    const today = await this.currentEdition(userId, window.dayKey, window.timezone);
    const edition = editionOf(today), album = classicByKey(today.albumKey);
    if (today.slot >= MAX_SLOT || !edition || !album) return false;
    const { listens } = await this.dayListens(userId, window.start, window.end);
    const progress = dayProgress(edition.tracks, [album.artist, edition.artistName], await this.comSpotifyAgora(userId, today, window.start, window.end, listens));
    if (!progress.complete) return false;
    const rows = await prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] });
    const cadernos = cadernosDo(user);
    const nextGenre: ClassicGenre = noCaderno(isGenre(today.nextGenre) ? today.nextGenre : "mistura", cadernos);
    const next = proximoDisco(historyOf(rows), nextGenre, album.genre, window.dayKey, cadernos);
    let row: Row;
    try {
      // a 2ª edição e o placar congelado da 1ª entram juntos: um não fica gravado sem o outro
      [row] = await prisma.$transaction([
        prisma.classicDay.create({ data: { userId, dayKey: window.dayKey, slot: today.slot + 1, timezone: window.timezone, albumKey: next.key, genre: nextGenre, nextGenre: today.nextGenre } }),
        prisma.classicDay.updateMany({ where: { id: today.id, result: { equals: Prisma.DbNull } }, data: { result: resultOf(progress, edition.tracks.length) as unknown as Prisma.InputJsonValue } }),
      ]);
    } catch (error) {
      // duas abas pedindo junto: vale a que gravou primeiro; qualquer outra falha sobe
      if ((error as { code?: string }).code === "P2002") return false;
      throw error;
    }
    // sem catálogo agora, a próxima leitura da folha tenta de novo
    await this.ensureEdition(row).catch(() => null);
    return true;
  }

  /** Outro mês do calendário, pra voltar nas edições antigas. Hoje, se cair nele, conta o que o banco já fechou. */
  async month(userId: string, monthKey: string, now = new Date()): Promise<ClassicMonth> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    await this.closePastDays(userId, window.dayKey);
    // só o mês pedido sai do banco; da história inteira basta saber onde ela começa
    const rows = await prisma.classicDay.findMany({ where: { userId, dayKey: { gte: `${monthKey}-01`, lte: `${monthKey}-31` } }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] });
    const primeira = await prisma.classicDay.findFirst({ where: { userId }, orderBy: { dayKey: "asc" }, select: { dayKey: true } });
    const ratings = new Map((await prisma.classicReview.findMany({ where: { userId, albumKey: { in: rows.map((row) => row.albumKey) } }, select: { albumKey: true, rating: true } })).map((review) => [review.albumKey, review.rating]));
    return monthOf(rows, monthKey, window.dayKey, resultFrom, primeira?.dayKey ?? null, ratings);
  }

  /** O Spotify da pessoa no Clássico, sozinho: a sala reouvindo um disco antigo precisa saber se dá pra tocar daqui. */
  async contaSpotify(userId: string): Promise<SpotifyConta> {
    return this.spotify.conta(userId).catch(() => null);
  }

  /** A estante: os discos que já saíram, com o melhor estado de cada um, e a fila dos próximos do calendário. */
  async estante(userId: string, now = new Date()): Promise<ClassicEstante> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    await this.closePastDays(userId, window.dayKey);
    const rows = await prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] });
    const [reviewRows, voltaRows] = await Promise.all([prisma.classicReview.findMany({ where: { userId } }), prisma.classicVolta.findMany({ where: { userId } })]);
    const reviews = new Map(reviewRows.map((review) => [review.albumKey, review]));
    const diaDe = chaveDoDia(window.timezone);
    const voltasDe = new Map(voltaRows.map((v) => [v.albumKey, juntarVoltas(lerVoltas(v.ouvidas), lerVoltas(v.spotify))]));
    const favoritas = await this.favoritasDe(userId);
    const favoritasDaEstante = (key: string) => (favoritas.get(key) ?? []).sort((x, y) => x.faixa - y.faixa).map((f) => ({ i: f.faixa, nome: f.nome, nota: f.nota }));
    const colecao = (key: string) => COLLECTIONS.find((collection) => collection.albums.includes(key))?.name ?? null;
    const minutos = (tracks: ClassicTrack[] | undefined, album: ClassicAlbum) =>
      tracks?.length ? Math.round(tracks.reduce((sum, track) => sum + track.durationSec, 0) / 60) : Math.round(album.tracks * 4.2);

    const discos = new Map<string, ClassicEstante["discos"][number]>();
    for (const row of rows) {
      const album = classicByKey(row.albumKey);
      if (!album) continue;
      const edition = editionOf(row), state = stateOf(resultFrom(row)), antes = discos.get(album.key);
      const review = reviews.get(album.key), originais = edicaoOriginal(album.key);
      // a última vez que saiu manda no dia; o estado é o melhor que ele já teve
      discos.set(album.key, {
        key: album.key, title: album.title, artist: album.artist, year: album.year, genre: GENRE_LABEL[album.genre], collection: colecao(album.key),
        minutes: minutos(edition?.tracks, album),
        artworkUrl: edition?.artworkUrl ?? antes?.artworkUrl ?? originais?.frente ?? null,
        verso: originais?.verso ?? null, dentro: originais?.dentro ?? null, dentroDir: originais?.dentroDir ?? null, edicao: originais?.edicao ?? null, why: album.why,
        faixas: edition?.tracks?.length ? edition.tracks.map(({ name, durationSec }) => ({ name, durationSec })) : antes?.faixas ?? null,
        state: antes && rank(antes.state) > rank(state) ? antes.state : state,
        rating: review?.rating ?? null, comment: review?.comment ?? null,
        dia: { dayKey: row.dayKey, slot: row.slot, date: longDate(row.dayKey) },
        lugar: row.dayKey === window.dayKey ? "hoje" : "estante",
        voltas: resumoVoltas(voltasDe.get(album.key) ?? [], edition?.tracks.length ?? antes?.faixas?.length ?? album.tracks, diaDe),
        favoritas: favoritasDaEstante(album.key),
      });
    }

    // a fila: o calendário andando pra frente, com o caderno de amanhã valendo nos dias seguintes
    const ultimo = rows.at(-1);
    if (ultimo) {
      const history = historyOf(rows);
      let genero: string | null = classicByKey(ultimo.albumKey)?.genre ?? null, dia = window.dayKey;
      const cadernos = cadernosDo(user);
      const caderno: ClassicGenre = noCaderno(isGenre(ultimo.nextGenre) ? ultimo.nextGenre : "mistura", cadernos);
      for (let vez = 0, fila = 0; vez < 16 && fila < 8; vez++) {
        const album = proximoDisco(history, caderno, genero, dia, cadernos);
        dia = shiftDay(dia, 1); genero = album.genre;
        history.push({ albumKey: album.key, dayKey: dia, heard: null });
        if (discos.has(album.key)) continue;
        const originais = edicaoOriginal(album.key);
        discos.set(album.key, {
          key: album.key, title: album.title, artist: album.artist, year: album.year, genre: GENRE_LABEL[album.genre], collection: colecao(album.key),
          minutes: minutos(undefined, album), artworkUrl: originais?.frente ?? null, verso: originais?.verso ?? null,
          dentro: originais?.dentro ?? null, dentroDir: originais?.dentroDir ?? null, edicao: originais?.edicao ?? null, why: album.why, faixas: null,
          state: null, rating: null, comment: null, dia: null, lugar: "fila", voltas: null, favoritas: [],
        });
        fila++;
      }
    }
    return { hoje: window.dayKey, discos: [...discos.values()] };
  }

  /**
   * Uma edição que já passou, inteira, pra ler de novo: a primeira página
   * como o dia terminou, a matéria, o boletim, o placar e a crítica. As faixas
   * ouvidas são contadas de novo pelo histórico daquele dia; a manchete segue
   * o placar que ficou guardado. Hoje não entra: hoje é a folha.
   */
  async day(userId: string, dayKey: string, now = new Date()): Promise<Array<ClassicsView["today"]>> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    if (dayKey >= window.dayKey) return [];
    await this.closePastDays(userId, window.dayKey);
    // só as linhas do dia saem do banco; o número da edição é quantas vieram antes
    const doDia = await prisma.classicDay.findMany({ where: { userId, dayKey }, orderBy: { slot: "asc" } });
    if (!doDia.length) return [];
    const antes = await prisma.classicDay.count({ where: { userId, dayKey: { lt: dayKey } } });
    const reviews = new Map((await prisma.classicReview.findMany({ where: { userId, albumKey: { in: doDia.map((row) => row.albumKey) } } })).map((review) => [review.albumKey, { rating: review.rating, comment: review.comment }]));
    const favoritas = await this.favoritasDe(userId, doDia.map((row) => row.albumKey));

    // o histórico do dia: recente, com o provedor junto (o sync atrasa); sem resposta dele, o que o banco tem
    const { start, end } = windowOf(dayKey, doDia[0].timezone);
    const recent = Date.now() - end.getTime() < CLOSE_WITH_LIVE_MS;
    const lidas = recent ? await this.closingListens(userId, start, end).catch(() => this.storedListens(userId, start, end)) : await this.storedListens(userId, start, end);
    const listens = comOuvidas(lidas, doDia);
    const primeira = doDia.find((row) => row.slot === 0), segunda = doDia.find((row) => row.slot > 0);
    const partes = primeira && segunda ? partir(primeira, segunda, listens) : null;

    return doDia.map((row, index) => {
      const album = classicByKey(row.albumKey) ?? CLASSICS[0];
      const edition = editionOf(row);
      const ouvidas = !partes ? listens : row.slot > 0 ? partes.segunda : partes.primeira;
      const progress = edition ? dayProgress(edition.tracks, [album.artist, edition.artistName], ouvidas) : emptyProgress();
      // sem placar guardado, o dia ainda não fechou a conta: a manchete diz isso, em vez de dar como final o que o banco tem até agora
      const result = resultFrom(row);
      const story = edition ? materiaDoDisco(album.key, edition.tracks) : null;
      const nextGenre: ClassicGenre = isGenre(row.nextGenre) ? row.nextGenre : "mistura";
      return {
        dayKey: row.dayKey, date: longDate(row.dayKey), editionNo: antes + index + 1,
        slot: row.slot, podeSegunda: false,
        album: albumOf(album), edition, progress, playing: null, spotify: spotifyLink(row),
        headline: pastManchete(album.title, result, manchetesDoDisco(album.key), edition?.tracks ?? []),
        story, nextGenre, review: reviews.get(album.key) ?? null, originais: edicaoOriginal(album.key),
        favoritas: favoritasDoDisco(favoritas.get(album.key) ?? [], edition?.tracks.length ?? 0),
      };
    });
  }

  /** As favoritas do leitor por disco; uma falha aqui deixa as marcas de fora, não a folha. */
  private async favoritasDe(userId: string, albumKeys?: string[]): Promise<Map<string, Array<{ faixa: number; nome: string; nota: string | null }>>> {
    try {
      const linhas = await prisma.classicFavorita.findMany({ where: { userId, ...(albumKeys ? { albumKey: { in: albumKeys } } : {}) }, select: { albumKey: true, faixa: true, nome: true, nota: true } });
      const porDisco = new Map<string, Array<{ faixa: number; nome: string; nota: string | null }>>();
      for (const { albumKey, ...linha } of linhas) porDisco.set(albumKey, [...(porDisco.get(albumKey) ?? []), linha]);
      return porDisco;
    } catch { return new Map(); }
  }

  /**
   * Marcar ou desmarcar uma faixa como favorita, com a anotação a lápis; mandar
   * de novo reescreve a anotação. Só pra um disco que já saiu no jornal do
   * leitor, e só faixa que a edição dele tem. Devolve as favoritas do disco.
   */
  async favorita(userId: string, albumKey: string, faixa: number, marcada: boolean, nota?: string | null): Promise<Favorita[] | null> {
    const rows = await prisma.classicDay.findMany({ where: { userId, albumKey }, orderBy: [{ dayKey: "desc" }, { slot: "desc" }] });
    const tracks = rows.map(editionOf).find((edition) => edition?.tracks.length)?.tracks;
    if (!tracks || !Number.isInteger(faixa) || faixa < 0 || faixa >= tracks.length) return null;
    const chave = { userId_albumKey_faixa: { userId, albumKey, faixa } };
    if (!marcada) await prisma.classicFavorita.deleteMany({ where: { userId, albumKey, faixa } });
    else {
      const data = { nome: tracks[faixa].name, nota: limpaNotaFavorita(nota) };
      await prisma.classicFavorita.upsert({ where: chave, create: { userId, albumKey, faixa, ...data }, update: data });
    }
    const linhas = await prisma.classicFavorita.findMany({ where: { userId, albumKey }, select: { faixa: true, nota: true } });
    return favoritasDoDisco(linhas, tracks.length);
  }

  /** A crítica do leitor: só pra um disco que já saiu no jornal dele; mandar de novo reescreve. */
  async review(userId: string, albumKey: string, rating: number, comment?: string | null) {
    const review = cleanReview(rating, comment);
    if (!review) return false;
    const day = await prisma.classicDay.findFirst({ where: { userId, albumKey }, select: { id: true } });
    if (!day) return false;
    await prisma.classicReview.upsert({
      where: { userId_albumKey: { userId, albumKey } },
      create: { userId, albumKey, ...review },
      update: review,
    });
    return true;
  }

  /**
   * O "ouvi" de quem não tem histórico (o amigo convidado): marca ou desmarca
   * faixas do disco que está na folha hoje, e cada marca vira uma audição.
   * Uma faixa marca na hora; várias de uma vez ("ouvi inteiro") entram
   * emendadas, cada uma começando quando a anterior acabou, terminando agora:
   * é o disco ouvido de uma vez, como o botão diz. Só o disco de hoje, e só a
   * edição que está na folha (a 1ª, depois da 2ª sair, já fechou a conta).
   */
  async marcar(userId: string, faixas: number[], marcada: boolean, now = new Date()): Promise<boolean> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    const row = await this.currentEdition(userId, window.dayKey, window.timezone);
    const edition = editionOf(row), album = classicByKey(row.albumKey);
    if (!edition?.tracks.length || !album) return false;
    const validas = [...new Set(faixas)].filter((i) => Number.isInteger(i) && i >= 0 && i < edition.tracks.length).sort((x, y) => x - y);
    if (!validas.length) return false;
    // a 2ª edição conta o que veio depois de sair: as marcas dela também
    const desde = new Date(row.slot > 0 ? Math.max(window.start.getTime(), row.createdAt.getTime() + 1000) : window.start.getTime());
    const doDia = { userId, albumKey: row.albumKey, at: { gte: desde, lt: window.end } };
    if (!marcada) {
      await prisma.classicMarca.deleteMany({ where: { ...doDia, faixa: { in: validas } } });
      return true;
    }
    const antes = await prisma.classicMarca.findMany({ where: doDia, select: { faixa: true, at: true } });
    const ja = new Set(antes.map((marca) => marca.faixa));
    const novas = validas.filter((i) => !ja.has(i));
    if (!novas.length) return true;
    const ats = horariosDasMarcas(novas.map((i) => edition.tracks[i].durationSec), Math.min(now.getTime(), window.end.getTime() - 1000),
      Math.max(desde.getTime(), ...antes.map((marca) => marca.at.getTime() + 1000)));
    await prisma.classicMarca.createMany({ data: novas.map((faixa, k) => ({ userId, albumKey: row.albumKey, faixa, nome: edition.tracks[faixa].name, artista: edition.artistName || album.artist, at: new Date(ats[k]) })) });
    return true;
  }

  /**
   * Outro disco hoje: um que ainda não saiu, sorteado no caderno do dia.
   * Só enquanto o disco de hoje não começou; ouvido pela metade, ele fica.
   */
  async shuffle(userId: string, now = new Date(), random = Math.random) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    const today = await this.currentEdition(userId, window.dayKey, window.timezone);
    const edition = editionOf(today), current = classicByKey(today.albumKey);
    if (edition && current) {
      const { listens } = await this.dayListens(userId, window.start, window.end);
      if (dayProgress(edition.tracks, [current.artist, edition.artistName], await this.comSpotifyAgora(userId, today, window.start, window.end, listens)).heard.length > 0) return false;
    }
    const history = await prisma.classicDay.findMany({ where: { userId }, select: { albumKey: true } });
    const used = new Set(history.map((row) => row.albumKey));
    const cadernos = cadernosDo(user);
    const genre: ClassicGenre = noCaderno(isGenre(today.genre) ? today.genre : "mistura", cadernos);
    const album = sortear(genre, used, random, cadernos);
    if (!album) return false;
    await prisma.classicDay.update({ where: { id: today.id }, data: { albumKey: album.key, edition: Prisma.DbNull, spotify: Prisma.DbNull } });
    return true;
  }

  /** A edição que está na folha hoje: a 2ª, se já saiu, senão o disco do dia; com a edição do catálogo buscada. */
  private async currentEdition(userId: string, dayKey: string, timezone: string): Promise<Row> {
    const first = await this.ensureToday(userId, dayKey, timezone);
    const latest = await prisma.classicDay.findFirst({ where: { userId, dayKey }, orderBy: { slot: "desc" } });
    return !latest || latest.id === first.id ? first : this.ensureEdition(latest);
  }

  /** O disco de hoje: escolhido uma vez, com a edição buscada no catálogo; sem catálogo, tenta de novo na próxima visita. */
  private async ensureToday(userId: string, dayKey: string, timezone: string): Promise<Row> {
    let row = await prisma.classicDay.findUnique({ where: { userId_dayKey_slot: { userId, dayKey, slot: 0 } } });
    if (!row) {
      // a véspera é a última edição dela: com 2ª edição, é dela o caderno que não pode repetir
      const rows = await prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "desc" }, { slot: "desc" }], select: { albumKey: true, dayKey: true, nextGenre: true, result: true } });
      const history = rows.map((r) => ({ albumKey: r.albumKey, dayKey: r.dayKey, heard: r.result && typeof r.result === "object" ? (r.result as unknown as DayResult).heard : null }));
      const yesterday = rows[0];
      const cadernos = cadernosDo(await prisma.user.findUnique({ where: { id: userId }, select: { classicCadernos: true } }));
      const genre: ClassicGenre = noCaderno(isGenre(yesterday?.nextGenre) ? yesterday.nextGenre : "mistura", cadernos);
      const album = pickAlbum(genre, history, yesterday ? classicByKey(yesterday.albumKey)?.genre ?? null : null, dayKey, cadernos);
      try {
        row = await prisma.classicDay.create({ data: { userId, dayKey, timezone, albumKey: album.key, genre } });
      } catch {
        // duas abas na virada do dia: vale a que gravou primeiro
        row = await prisma.classicDay.findUniqueOrThrow({ where: { userId_dayKey_slot: { userId, dayKey, slot: 0 } } });
      }
    }
    return this.ensureEdition(row);
  }

  /**
   * A edição do catálogo pro disco da linha, uma vez; sem catálogo, fica pra
   * próxima visita. Só grava se a linha ainda é do mesmo disco: um "outro disco"
   * no meio da busca não herda as faixas do anterior.
   */
  private async ensureEdition(row: Row): Promise<Row> {
    if (row.edition) return row;
    const album = classicByKey(row.albumKey);
    // o amigo pega a edição que o disco já teve noutra jornada (a do dono, na mesma ordem): sem ir ao catálogo
    const guardada = this.amigo && album ? await this.edicaoGuardada(row.albumKey) : null;
    const edition = guardada?.edition ?? (album ? await this.resolveEdition(album).catch(() => null) : null);
    if (!edition) return row;
    // do Spotify, só o endereço público do disco, pra abrir lá; as ouvidas de quem guardou não vêm
    const spotify = guardada?.spotify && !row.spotify ? { spotify: guardada.spotify as unknown as Prisma.InputJsonValue } : {};
    const saved = await prisma.classicDay.updateMany({ where: { id: row.id, albumKey: row.albumKey, edition: { equals: Prisma.DbNull } }, data: { edition: edition as unknown as Prisma.InputJsonValue, ...spotify } });
    return saved.count ? { ...row, edition: edition as unknown as Row["edition"], ...(spotify.spotify ? { spotify: spotify.spotify as Row["spotify"] } : {}) } : (await prisma.classicDay.findUnique({ where: { id: row.id } })) ?? row;
  }

  /** A edição de um disco que já saiu noutra jornada, e o disco no Spotify sem as ouvidas de ninguém. */
  private async edicaoGuardada(albumKey: string): Promise<{ edition: ClassicEdition; spotify: DaySpotify | null } | null> {
    const found = await prisma.classicDay.findFirst({ where: { albumKey, NOT: { edition: { equals: Prisma.DbNull } } }, orderBy: { createdAt: "desc" }, select: { edition: true, spotify: true } }).catch(() => null);
    const edition = found?.edition && typeof found.edition === "object" ? (found.edition as unknown as ClassicEdition) : null;
    if (!edition?.tracks?.length) return null;
    const lido = readDaySpotify(found!.spotify);
    return { edition, spotify: lido?.procurado ? { albumId: lido.albumId, uri: lido.uri, url: lido.url, ouvidas: [], procurado: true } : null };
  }

  /** A edição do disco na Apple: o tamanho original e o título igual primeiro; faixas-bônus no fim ficam de fora. */
  async resolveEdition(album: ClassicAlbum): Promise<ClassicEdition | null> {
    // um single com o nome do disco ("Chega de Saudade") não é o disco
    // nem remix, ao vivo ou tributo com o mesmo nome: esses trocam as faixas do disco
    const marca = album.live ? OUTRO_SEM_VIVO : OUTRO_DISCO;
    const outro = (name: string) => marca.test(name) && !marca.test(album.title);
    const whole = (rows: Awaited<ReturnType<AlbumEditionProvider["searchEditions"]>>) => rows.filter((row) => row.trackCount >= Math.ceil(album.tracks * 0.6) && !outro(row.albumName));
    let found = whole(await this.catalog.searchEditions(album.artist, album.title, { anyEdition: true }));
    if (!found.length && this.catalog.artistEditions) found = whole(await this.catalog.artistEditions(album.artist, album.title));
    // o tamanho original primeiro (é o sinal mais forte da ordem de faixas do disco), depois o título escrito igual
    const ranked = [...found].sort((x, y) =>
      Math.abs(x.trackCount - album.tracks) - Math.abs(y.trackCount - album.tracks)
      // "Cartola" de 1974 e "Cartola" de 1976: o ano desempata
      || Number(anoDe(y.releaseDate) === album.year) - Number(anoDe(x.releaseDate) === album.year)
      || Number(sameRecordingText(y.albumName, album.title)) - Number(sameRecordingText(x.albumName, album.title))
      || (x.explicitness === "cleaned" ? 1 : 0) - (y.explicitness === "cleaned" ? 1 : 0));
    for (const summary of ranked.slice(0, 3)) {
      const edition = await this.catalog.lookupEdition(summary.collectionId);
      if (!edition?.tracks.length) continue;
      // o nome engana, as faixas não: metade delas remixada é outro disco
      if (edition.tracks.filter((track) => outro(track.trackName)).length > edition.tracks.length / 2) continue;
      return { collectionId: edition.album.collectionId, albumName: edition.album.albumName, artistName: edition.album.artistName,
        artworkUrl: edition.album.artworkUrl, sourceUrl: edition.album.sourceUrl, tracks: originalTracks(edition.tracks, album.tracks, !sameRecordingText(edition.album.albumName, album.title), album.discs ?? 1) };
    }
    return null;
  }

  /** Fecha os dias que passaram: o progresso daquele dia, contado uma vez e guardado. */
  private async closePastDays(userId: string, todayKey: string) {
    const open = await prisma.classicDay.findMany({ where: { userId, result: { equals: Prisma.DbNull }, dayKey: { lt: todayKey } } });
    for (const row of open) {
      const edition = editionOf(row), album = classicByKey(row.albumKey);
      let result: DayResult = { heard: 0, total: edition?.tracks.length ?? album?.tracks ?? 0, last: -1, breaks: 0, complete: false, tacada: false };
      if (edition && album) {
        const { start, end } = windowOf(row.dayKey, row.timezone);
        // o sync é de hora em hora: o fim de um dia recente ainda pode não estar no banco, então lê o provedor também.
        // Sem resposta dele, espera a próxima visita em vez de congelar o dia pela metade.
        const recent = Date.now() - end.getTime() < CLOSE_WITH_LIVE_MS;
        // quem só tem o Spotify não tem provedor de histórico pra esperar: o dia fecha com o banco e as ouvidas guardadas
        let listens = recent ? await this.closingListens(userId, start, end).catch(async () => (readDaySpotify(row.spotify)?.ouvidas.length && !(await this.temHistorico(userId)) ? this.storedListens(userId, start, end) : null))
          : await this.storedListens(userId, start, end);
        if (!listens) continue;
        const primeira = row.slot > 0 ? await prisma.classicDay.findUnique({ where: { userId_dayKey_slot: { userId, dayKey: row.dayKey, slot: 0 } } }) : null;
        listens = comOuvidas(listens, [row, primeira]);
        // a 2ª edição conta só o que veio depois da faixa que fechou a 1ª
        if (primeira) listens = partir(primeira, row, listens).segunda;
        result = resultOf(dayProgress(edition.tracks, [album.artist, edition.artistName], listens), edition.tracks.length);
      }
      // duas visitas fechando o mesmo dia: vale a primeira, a outra não sobrescreve
      await prisma.classicDay.updateMany({ where: { id: row.id, result: { equals: Prisma.DbNull } }, data: { result: result as unknown as Prisma.InputJsonValue } });
    }
    await this.recontar(userId, todayKey);
  }

  /**
   * Os dias fechados por uma conta mais velha, recontados uma vez com as
   * audições guardadas. Só o disco que fechou inteiro sem tacada pode mudar
   * (a tocada repetida derrubava a tacada); o resto só ganha a versão nova.
   */
  private async recontar(userId: string, todayKey: string) {
    const fechados = await prisma.classicDay.findMany({ where: { userId, dayKey: { lt: todayKey }, NOT: { result: { equals: Prisma.DbNull } } }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] });
    for (const row of fechados) {
      const guardado = resultFrom(row);
      if (!guardado || (guardado.contagem ?? 1) >= CONTAGEM) continue;
      let novo: DayResult = { ...guardado, contagem: CONTAGEM };
      const edition = editionOf(row), album = classicByKey(row.albumKey);
      if (guardado.complete && !guardado.tacada && edition?.tracks.length && album) {
        const { start, end } = windowOf(row.dayKey, row.timezone);
        const irmas = fechados.filter((other) => other.dayKey === row.dayKey && other.id !== row.id);
        const primeira = row.slot > 0 ? irmas.find((other) => other.slot === 0) ?? null : null;
        const seguinte = irmas.find((other) => other.slot === row.slot + 1) ?? null;
        let listens = comOuvidas(await this.storedListens(userId, start, end), [row, primeira]);
        // a 2ª edição conta o que veio depois de a 1ª fechar; a edição que teve uma seguinte, o que veio antes de ela sair
        if (primeira) listens = partir(primeira, row, listens).segunda;
        if (seguinte) listens = listens.filter((listen) => listen.at < Math.floor(seguinte.createdAt.getTime() / 1000));
        novo = recontado(guardado, resultOf(dayProgress(edition.tracks, [album.artist, edition.artistName], listens), edition.tracks.length));
      }
      // só troca o que ainda está como foi lido: outra visita recontando junto não grava por cima
      await prisma.classicDay.updateMany({ where: { id: row.id, updatedAt: row.updatedAt }, data: { result: novo as unknown as Prisma.InputJsonValue } });
    }
  }

  /** A pessoa tem de onde ler o histórico (ListenBrainz da configuração ou Last.fm ligado)? */
  private async temHistorico(userId: string): Promise<boolean> {
    const source = activeHistorySource();
    if (source.username) return true;
    return Boolean(await prisma.providerConnection.findUnique({ where: { userId_provider: { userId, provider: source.provider } }, select: { id: true } }));
  }

  /**
   * As voltas: as tocadas do histórico dos últimos 7 dias e as recentes do
   * Spotify que são faixas de discos que já passaram, depois do dia deles.
   * Guarda as novas (do histórico e do Spotify em colunas separadas: as do
   * Spotify saem ao desconectar) e devolve os discos que voltaram hoje.
   */
  private async guardarVoltas(userId: string, rows: Row[], hoje: Listen[], plays: SpotifyPlay[] | null, window: DayWindow, now: Date): Promise<ClassicsView["voltas"]> {
    const deHoje = new Set(rows.filter((row) => row.dayKey === window.dayKey).map((row) => row.albumKey));
    const ultimo = new Map<string, Row>();
    for (const row of rows) if (row.dayKey < window.dayKey && !deHoje.has(row.albumKey)) ultimo.set(row.albumKey, row);
    const discos: DiscoPassado[] = [];
    for (const row of ultimo.values()) {
      const edition = editionOf(row), album = classicByKey(row.albumKey);
      if (!edition?.tracks.length || !album) continue;
      discos.push({ albumKey: album.key, tracks: edition.tracks, artists: [album.artist, edition.artistName], depoisDe: Math.floor(windowOf(row.dayKey, row.timezone).end.getTime() / 1000) });
    }
    if (!discos.length) return [];
    const [semana, guardadas] = await Promise.all([
      this.storedListens(userId, new Date(now.getTime() - 7 * 86_400_000), now),
      prisma.classicVolta.findMany({ where: { userId } }),
    ]);
    const doHistorico = acharVoltas(discos, [...semana, ...hoje]);
    const doSpotify = acharVoltas(discos, (plays ?? []).map((play) => ({ artist: play.artist, track: play.track, at: play.at })));
    const porDisco = new Map(guardadas.map((v) => [v.albumKey, v]));
    const todas = new Map<string, Volta[]>();
    await Promise.all(discos.map(async (disco) => {
      const antes = porDisco.get(disco.albumKey);
      const hist0 = lerVoltas(antes?.ouvidas), spot0 = lerVoltas(antes?.spotify);
      const hist1 = juntarVoltas(hist0, doHistorico.get(disco.albumKey) ?? []), spot1 = juntarVoltas(spot0, doSpotify.get(disco.albumKey) ?? []);
      todas.set(disco.albumKey, juntarVoltas(hist1, spot1));
      if (hist1.length === hist0.length && spot1.length === spot0.length) return;
      // o Spotify desconectado no meio da visita: o que veio de lá não entra
      const spotify = spot1.length > spot0.length && !(await prisma.providerConnection.findFirst({ where: { userId, provider: "spotify" }, select: { id: true } })) ? spot0 : spot1;
      const data = { ouvidas: hist1 as unknown as Prisma.InputJsonValue, spotify: spotify as unknown as Prisma.InputJsonValue };
      await prisma.classicVolta.upsert({ where: { userId_albumKey: { userId, albumKey: disco.albumKey } }, create: { userId, albumKey: disco.albumKey, ...data }, update: data });
    }));
    const diaDe = chaveDoDia(window.timezone);
    return discos.flatMap((disco) => {
      const hojeDele = (todas.get(disco.albumKey) ?? []).filter((v) => diaDe(v.at) === window.dayKey);
      if (!hojeDele.length) return [];
      const faixas = new Set(hojeDele.map((v) => v.i)).size, row = ultimo.get(disco.albumKey)!;
      return [{ albumKey: disco.albumKey, title: classicByKey(disco.albumKey)?.title ?? disco.albumKey, artworkUrl: editionOf(row)?.artworkUrl ?? null, faixas, inteiro: faixas >= disco.tracks.length, ultima: Math.max(...hojeDele.map((v) => v.at)) }];
    }).sort((x, y) => y.ultima - x.ultima).map(({ ultima: _ultima, ...volta }) => volta);
  }

  private async storedListens(userId: string, start: Date, end: Date): Promise<Listen[]> {
    // o amigo não tem histórico: as audições dele são o "ouvi" que ele marcou
    if (this.amigo) {
      const marcas = await prisma.classicMarca.findMany({ where: { userId, at: { gte: start, lt: end } }, select: { artista: true, nome: true, at: true } });
      return marcas.map((marca) => ({ artist: marca.artista, track: marca.nome, at: Math.floor(marca.at.getTime() / 1000) }));
    }
    const events = await prisma.listeningEvent.findMany({ where: { userId, playedAt: { gte: start, lt: end } }, select: { rawArtistName: true, rawTrackName: true, playedAt: true } });
    return events.map((event) => ({ artist: event.rawArtistName, track: event.rawTrackName, at: Math.floor(event.playedAt.getTime() / 1000) }));
  }

  /** Hoje: o que já está no banco e o que o provedor tem de mais novo, sem duplicar; `liveOk` diz se o provedor respondeu. */
  private async dayListens(userId: string, start: Date, end: Date): Promise<{ listens: Listen[]; liveOk: boolean }> {
    const stored = await this.storedListens(userId, start, end);
    const live = await this.liveListens(userId, start, end).catch(() => null);
    return { listens: mergeListens(stored, live ?? [], end), liveOk: live !== null };
  }

  /** Um dia que acabou: banco e provedor, os dois obrigatórios; sem conta ligada ou sem resposta, é erro e o dia espera. */
  private async closingListens(userId: string, start: Date, end: Date): Promise<Listen[]> {
    // sem provedor pra esperar: o dia do amigo fecha com o que ele marcou
    if (this.amigo) return this.storedListens(userId, start, end);
    const stored = await this.storedListens(userId, start, end);
    const live = await this.liveListens(userId, start, end, true);
    return mergeListens(stored, live, end);
  }

  private async liveListens(userId: string, start: Date, end: Date, strict = false): Promise<Listen[]> {
    // o provedor de histórico da configuração é o do dono: o amigo nunca lê dele
    if (this.amigo) return [];
    const key = `${start.toISOString()}|${end.toISOString()}`, cached = liveCache.get(userId);
    if (cached && cached.key === key && Date.now() - cached.at < LIVE_MS) return cached.listens;
    const source = activeHistorySource();
    const username = source.username ?? (await prisma.providerConnection.findUnique({ where: { userId_provider: { userId, provider: source.provider } }, select: { username: true } }))?.username;
    if (!username) {
      if (strict) throw new Error("Sem conta de histórico ligada");
      return [];
    }
    // até o fim do dia pedido: num dia que já passou, o que veio depois não empurra as audições dele pra fora da página
    const to = Math.min(Math.floor(end.getTime() / 1000), Math.floor(Date.now() / 1000) + 60);
    // um provedor travado não segura a folha até a rota cair: passado o prazo, vale o que o banco tem
    const page = await comPrazo(historyProvider(source.provider).fetchListens({ username, from: Math.floor(start.getTime() / 1000) - 1, to, limit: 1000 }), LIVE_PRAZO_MS);
    const listens = page.items.map((item) => ({ artist: item.rawArtistName, track: item.rawTrackName, at: item.playedAtUtcSeconds }));
    liveCache.set(userId, { at: Date.now(), key, listens });
    while (liveCache.size > 50) liveCache.delete(liveCache.keys().next().value!);
    return listens;
  }
}

/** O histórico do dia mais as ouvidas do Spotify guardadas em cada edição dele. */
function comOuvidas(listens: Listen[], rows: Array<Row | null>): Listen[] {
  return rows.reduce((all, row) => {
    const spotify = row && readDaySpotify(row.spotify), edition = row && editionOf(row), album = row && classicByKey(row.albumKey);
    return spotify && edition && album ? comSpotify(all, spotify.ouvidas, edition.tracks, [album.artist, edition.artistName]) : all;
  }, listens);
}

/**
 * A faixa do disco no ar: pelo nome, como o histórico; com o Spotify, quando o
 * nome não bate mas toca o próprio disco achado lá, pelo número da faixa.
 */
function indiceNoAr(tracks: ClassicTrack[], artists: string[], tocando: { artist: string; track: string }, agora: SpotifyNowPlaying | null, albumId: string | null): number {
  const index = trackIndex(tracks, artists, tocando);
  if (index >= 0 || !agora || !albumId || agora.albumId !== albumId || agora.discNumber !== 1) return index;
  return agora.trackNumber >= 1 && agora.trackNumber <= tracks.length ? agora.trackNumber - 1 : -1;
}

/** O banco mais o que o provedor tem de novo, sem repetir a mesma audição (mesma faixa no mesmo minuto). */
function mergeListens(stored: Listen[], live: Listen[], end: Date): Listen[] {
  const key = (listen: Listen) => `${listen.track.toLowerCase()}|${Math.round(listen.at / 60)}`;
  const seen = new Set(stored.map(key));
  return [...stored, ...live.filter((listen) => listen.at < end.getTime() / 1000 && !seen.has(key(listen)))];
}

const BONUS = /\b(bonus|demo|live|ao vivo|remix|mix|version|versão|edit|instrumental|acoustic|ac[uú]stic[oa]|outtake|take \d|rehearsal|session|mono|alternate)\b/i;

/**
 * O disco como saiu: só o disco 1 das edições de luxo e sem as faixas-bônus
 * penduradas no fim. Faixa do meio nunca sai (uma edição que divide uma
 * faixa em duas ainda tem o disco inteiro).
 */
export function originalTracks(tracks: Array<{ trackName: string; disc: number; durationMs: number | null }>, expected: number, reissue = false, discs = 1): ClassicTrack[] {
  let kept = tracks.filter((track) => track.disc <= discs);
  if (!kept.length) kept = tracks;
  while (kept.length > expected && BONUS.test(kept[kept.length - 1].trackName.replace(/^[^([-]*/, ""))) kept = kept.slice(0, -1);
  // numa reedição ("Deluxe", "Expanded") o que passa do original é extra; no título original, só um exagero é
  if (kept.length > (reissue ? expected : expected + 2)) kept = kept.slice(0, expected);
  return kept.map((track) => ({ name: track.trackName, durationSec: Math.round((track.durationMs ?? 240_000) / 1000) }));
}

/** Onde as duas edições de um dia se separam: a 2ª saiu quando a linha foi criada; a 1ª fechou na faixa que completou o disco. */
function partir(primeira: Row, segunda: Row, listens: Listen[]) {
  const saiu = Math.floor(segunda.createdAt.getTime() / 1000);
  const edition = editionOf(primeira), album = classicByKey(primeira.albumKey);
  const fechou = edition && album ? dayProgress(edition.tracks, [album.artist, edition.artistName], listens.filter((listen) => listen.at < saiu)).completeAt : null;
  return partirAudicoes(listens, saiu, fechou);
}

/**
 * Os horários das marcas de várias faixas de uma vez: emendadas, cada uma
 * começando quando a anterior acabou, a última agora. Sem caber depois de
 * `piso` (a última marca, ou a hora em que a edição saiu), vão de segundo em
 * segundo a partir dele: a ordem fica, e nada cai antes do que já contou.
 */
export function horariosDasMarcas(duracoesSec: number[], agoraMs: number, pisoMs: number): number[] {
  const ats: number[] = [];
  let t = agoraMs;
  for (let k = duracoesSec.length - 1; k >= 0; k--) { ats[k] = t; if (k > 0) t -= duracoesSec[k - 1] * 1000; }
  return ats.map((at, k) => Math.max(at, pisoMs + k * 1000));
}

function historyOf(rows: Row[]): PickHistory[] {
  return rows.map((row) => ({ albumKey: row.albumKey, dayKey: row.dayKey, heard: resultFrom(row)?.heard ?? null }));
}

function shiftDay(dayKey: string, delta: number) {
  return new Date(Date.parse(`${dayKey}T12:00:00Z`) + delta * 86_400_000).toISOString().slice(0, 10);
}

/** O calendário de um mês: o disco do dia em cada quadradinho; a 2ª edição vem junto, pra ir encostada nele. */
function monthOf(rows: Row[], monthKey: string, todayKey: string, resultFor: (row: Row) => DayResult | null, primeiroDia: string | null, ratings: Map<string, number> = new Map()): ClassicMonth {
  const [year, month] = monthKey.split("-").map(Number);
  const days = rows.filter((row) => row.slot === 0 && row.dayKey.startsWith(`${monthKey}-`)).map((row) => {
    const album = classicByKey(row.albumKey);
    const outraRow = rows.filter((other) => other.dayKey === row.dayKey && other.slot > 0).sort((x, y) => y.slot - x.slot)[0];
    const outra = outraRow ? {
      slot: outraRow.slot, albumKey: outraRow.albumKey, title: classicByKey(outraRow.albumKey)?.title ?? outraRow.albumKey,
      artworkUrl: editionOf(outraRow)?.artworkUrl ?? null, state: stateOf(resultFor(outraRow)),
    } : null;
    return {
      day: Number(row.dayKey.slice(8)), dayKey: row.dayKey, albumKey: row.albumKey, title: album?.title ?? row.albumKey,
      artworkUrl: editionOf(row)?.artworkUrl ?? null, state: stateOf(resultFor(row)), today: row.dayKey === todayKey,
      segunda: Boolean(outra), outra,
      rating: ratings.get(row.albumKey) ?? null,
      minutes: Math.round((editionOf(row)?.tracks ?? []).reduce((sum, track) => sum + track.durationSec, 0) / 60),
      genre: album ? GENRE_LABEL[album.genre] : "",
    };
  });
  const today = todayKey.startsWith(`${monthKey}-`) ? Number(todayKey.slice(8)) : monthKey < todayKey ? 32 : 0;
  return { year, month, today, hoje: todayKey, primeiro: (primeiroDia ?? todayKey).slice(0, 7), days };
}

/** O disco da edição no Spotify, pra tocar e abrir; sem saber se está guardado. */
function spotifyLink(row: Row): ClassicsView["today"]["spotify"] {
  const spotify = readDaySpotify(row.spotify);
  return spotify?.uri && spotify.url ? { uri: spotify.uri, url: spotify.url, saved: null } : null;
}

const albumOf = (album: ClassicAlbum): ClassicsView["today"]["album"] =>
  ({ key: album.key, title: album.title, artist: album.artist, year: album.year, genre: GENRE_LABEL[album.genre], genreKey: album.genre, why: album.why });
