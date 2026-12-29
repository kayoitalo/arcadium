import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { sameRecordingText } from "@/lib/music/recording-match";
import { VISITOR_HISTORY_DELAY_MS } from "@/lib/security/visitor-policy";
import { ItunesCatalogAdapter } from "@/modules/enrichment/infrastructure/itunes-catalog-adapter";
import { activeHistorySource, historyProvider } from "@/modules/listening/application/history-source";
import { loadNowPlaying } from "@/modules/listening/application/now-playing";
import type { AlbumEdition, AlbumEditionProvider } from "@/modules/recommendations/domain/album-journey";
import { CLASSIC_GENRES, CLASSICS, COLLECTIONS, GENRE_LABEL, classicByKey, type AlbumGenre, type ClassicAlbum, type ClassicGenre } from "../domain/catalog";
import { chaveDoDia, dayWindow, isDayKey, longDate, windowOf, type DayWindow } from "../domain/calendar";
import { noCaderno, originalTracks, partirAudicoes, pickAlbum, proximoDisco, proximoDiscoAntigo, semanaDe, sortear, type PickHistory } from "../domain/selecao";
import { albumFraction, discoFechado, type AlbumState, type ClassicChamada, type ClassicEdition, type ClassicEstante, type ClassicMonth, type ClassicsView, type SpotifyConta } from "./classics-view";
import { favoritasDoDisco, limpaNotaFavorita, type Favorita } from "../domain/favoritas";
import { acharVoltas, fechamentos, juntarVoltas, lerVoltas, resumoVoltas, type DiscoPassado, type Fechamento, type Volta } from "../domain/voltas";
import { pastManchete, todayHeadline } from "../domain/manchete";
import { CONTAGEM, comFaixas, dayProgress, emptyProgress, fechouNaOrdem, recontado, resultOf, trackIndex, type ClassicTrack, type DayResult, type Listen } from "../domain/progress";
import { edicaoApple } from "../domain/edicoes-apple";
import { manchetesDoDisco, materiaDoDisco } from "../domain/materias";
import { cleanReview, lerCritica, type ClassicReview, type Critica } from "../domain/review";
import { ganchosDe } from "../domain/pontes";
import { edicaoOriginal } from "../domain/edicoes-originais";
import { fichaDe } from "../domain/portas";
import { comSpotify, juntarOuvidas, pickSpotifyAlbum, readDaySpotify, spotifyOuvidas, type DaySpotify, type SpotifyAlbumCandidate, type SpotifyPlay } from "../domain/spotify";
import { cadernosValidos } from "../domain/guia";
import { semNotaDeEdicao } from "./escuta";
import { getConnectionStatus } from "@/modules/spotify/application/spotify-connection";
import { spotifyAlbumsSaved, spotifyNowPlaying, spotifyRecentlyPlayed, spotifySearchAlbums, type SpotifyNowPlaying } from "@/modules/spotify/application/spotify-player";
import { isSpotifyCatalogConfigured } from "@/modules/spotify/infrastructure/spotify-catalog-token";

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

const spotifyDoClassico: ClassicSpotifyPort = {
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

type Row = Awaited<ReturnType<typeof prisma.classicDay.findMany>>[number];

/** O que o Clássico lê da conta: o fuso e os cadernos escolhidos. */
const LEITOR = { timezone: true, classicCadernos: true } as const;
const cadernosDo = (user: { classicCadernos?: string[] } | null): AlbumGenre[] => cadernosValidos(user?.classicCadernos ?? []);

const editionOf = (row: Row): ClassicEdition | null => (row.edition && typeof row.edition === "object" ? semNotaDeEdicao(row.edition as unknown as ClassicEdition) : null);
const resultFrom = (row: Row): DayResult | null => (row.result && typeof row.result === "object" ? (row.result as unknown as DayResult) : null);
const stateOf = (result: DayResult | null): AlbumState =>
  !result || result.heard === 0 ? null : result.tacada ? "tacada" : fechouNaOrdem(result) ? "ordem" : result.complete ? "inteiro" : { heard: result.heard, total: result.total };
const rank = (state: AlbumState) => (state === "tacada" ? 4 : state === "ordem" ? 3 : state === "inteiro" ? 2 : state ? 1 + state.heard / Math.max(1, state.total) / 2 : 0);
const isGenre = (value: unknown): value is ClassicGenre => typeof value === "string" && (CLASSIC_GENRES as readonly string[]).includes(value);

/** Título de outro disco com o mesmo nome: remixado, ao vivo, tributo, karaokê. */
const anoDe = (date: string | null) => (date ? Number(date.slice(0, 4)) : null);
const OUTRO_DISCO = /(?<![\p{L}])(remix(es|ed)?|reworks?|live|ao vivo|en vivo|tribute|tributo|karaoke|instrumentals?|covers?|acoustic|ac[uú]stic[oa]|drumless|screwed|chopped|playback|demos?)(?![\p{L}])/iu;
/** Num disco ao vivo, "(Ao Vivo)" é o próprio disco; remix e tributo continuam sendo outro. */
const OUTRO_SEM_VIVO = /(?<![\p{L}])(remix(es|ed)?|reworks?|tribute|tributo|karaoke|instrumentals?|covers?|acoustic|ac[uú]stic[oa]|drumless|screwed|chopped|playback|demos?)(?![\p{L}])/iu;
/** "Revolver (2022 Mix)": o mesmo disco, remixado depois. Só na falta do original. */
const REMIXADO = /\bmix\b/i;

/** Quantas edições a mais um dia pode ter: uma, a 2ª edição. */
const MAX_SLOT = 1;

/** Um dia que acabou há menos que isso fecha com a leitura do provedor junto; mais velho, o banco já tem tudo. */
const CLOSE_WITH_LIVE_MS = 3 * 86_400_000;
const liveCache = new Map<string, { at: number; key: string; listens: Listen[] }>();
const LIVE_MS = 10_000;
/** Quanto a folha espera o provedor responder antes de seguir com o banco. */
const LIVE_PRAZO_MS = 6_000;
/** O disco que a Apple não tem: por uma hora, reabrir a folha não procura de novo (cada busca espera a vez na fila da Apple). */
const SEM_EDICAO_MS = 3_600_000;
const semEdicaoAte = new Map<string, number>();

/** A promessa, ou um erro se ela passar do prazo. */
function comPrazo<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error("O provedor não respondeu a tempo")), ms); });
  return Promise.race([promise, prazo]).finally(() => clearTimeout(timer));
}

/** A visita chegou antes da primeira edição: ela não abre o jornal pelo dono. */
export class SemEdicao extends Error {}

export class ClassicsService {
  /**
   * A visita só lê: não abre o dia, não fecha os que passaram, não anuncia nem
   * procura nada, e não vai a provedor nenhum. E das últimas horas do dono,
   * as mesmas do histórico, nada aparece.
   */
  private readonly visita: boolean;

  constructor(
    private catalog: AlbumEditionProvider & Partial<Pick<ItunesCatalogAdapter, "artistEditions">> = new ItunesCatalogAdapter(),
    private spotify: ClassicSpotifyPort = spotifyDoClassico,
    /** false na visita: a folha sai sem a conta do Spotify do dono e sem o que toca agora. */
    private aoVivo = true,
    /**
     * O amigo convidado: sem histórico de escuta, as audições são o "ouvi"
     * marcado à mão; nenhum provedor por conta dele (nem histórico, nem
     * Spotify, nem o que toca agora). A edição vem guardada de outra jornada
     * quando o disco já saiu lá; senão, vai ao catálogo que a rota passar. O
     * disco no Spotify também: só procura com o `spotify` que a rota der.
     */
    private amigo = false,
  ) {
    this.visita = !aoVivo && !amigo;
    if (amigo) this.aoVivo = false;
    if (!this.aoVivo) this.spotify = { ...spotify, conta: async () => null };
    if (amigo && spotify === spotifyDoClassico) this.spotify = { ...this.spotify, catalogo: () => false };
  }

  /** Até quando as audições podem ser lidas: na visita, só até horas atrás. */
  private ate(end: Date, now: Date): Date {
    return this.visita ? new Date(Math.min(end.getTime(), now.getTime() - VISITOR_HISTORY_DELAY_MS)) : end;
  }

  /** Uma edição que ainda não pode aparecer pra visita: a 2ª que acabou de sair conta que a 1ª fechou agora. */
  private recente(row: { slot: number; createdAt: Date }, now: Date): boolean {
    return this.visita && row.slot > 0 && row.createdAt > this.ate(now, now);
  }

  /** As linhas como a visita pode ver: sem o placar nem as ouvidas das últimas horas. Pros outros, como estão. */
  private linhas(rows: Row[], now: Date): Row[] {
    if (!this.visita) return rows;
    const ate = this.ate(now, now);
    return rows.filter((row) => !this.recente(row, now)).map((row) => {
      const spotify = readDaySpotify(row.spotify);
      return { ...row, result: windowOf(row.dayKey, row.timezone).end > ate ? null : row.result,
        spotify: spotify ? ({ ...spotify, ouvidas: spotify.ouvidas.filter((o) => o.at * 1000 < ate.getTime()) } as unknown as Row["spotify"]) : row.spotify };
    });
  }

  private voltasAte(voltas: Volta[], now: Date): Volta[] {
    return this.visita ? voltas.filter((v) => v.at * 1000 < this.ate(now, now).getTime()) : voltas;
  }

  async view(userId: string, now = new Date()): Promise<ClassicsView> {
    // o que não depende de nada sai junto: cada ida ao banco ou ao Spotify em fila somava na espera da folha
    const [user, conta] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: LEITOR }),
      this.spotify.conta(userId).catch(() => null),
    ]);
    // a visita lê a última edição que o dono abriu, no dia dela; se a de hoje ainda não saiu, não é a visita que tira
    const publicadas = this.visita ? this.linhas(await prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] }), now) : null;
    const ultima = publicadas?.at(-1);
    if (publicadas && !ultima) throw new SemEdicao();
    const window = ultima ? { ...dayWindow(now, ultima.timezone), ...windowOf(ultima.dayKey, ultima.timezone), dayKey: ultima.dayKey } : dayWindow(now, user?.timezone);
    // o dia de hoje no provedor e o que toca agora não dependem do resto: saem já, e a folha só espera o que faltar
    const lendoHoje = this.dayListens(userId, window.start, this.ate(window.end, now));
    const lendoAgora = conta === "conta" ? this.spotify.agora(userId).catch(() => null) : Promise.resolve(null);
    const lendoTocando = this.aoVivo ? loadNowPlaying(userId).catch(() => null) : Promise.resolve(null);
    // se a folha falhar antes de chegar nela, a leitura não vira erro solto
    lendoHoje.catch(() => {});
    // as tocadas do Spotify, lidas uma vez: primeiro entram nos dias que ainda não fecharam, senão um dia fecharia sem as últimas delas
    const plays = conta === "conta" ? await this.spotify.recentes(userId).catch(() => null) : null;
    await this.guardarAbertos(userId, plays, window.dayKey);
    // fecha os dias passados antes de escolher o de hoje: a repescagem precisa saber o que ficou na banca
    await this.closePastDays(userId, window.dayKey);
    // a edição que está na folha: a 2ª, se já saiu; senão, o disco do dia; com o disco achado no Spotify
    let today = ultima ?? await this.ensureSpotifyAlbum(await this.currentEdition(userId, window.dayKey, window.timezone));
    const [rows, reviews, favoritas] = await Promise.all([
      publicadas ?? prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] }),
      this.criticasDe(userId, window),
      this.favoritasDe(userId),
    ]);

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
      const [read, lidoAgora] = await Promise.all([lendoHoje, lendoAgora]);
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
      tocando = agora ?? await lendoTocando;
    }
    // as voltas andam junto com o resto da folha: uma falha aqui não derruba a folha, só deixa a nota de fora
    const voltando = this.guardarVoltas(userId, rows, hist, plays, window, now).catch(() => ({ hoje: [], todas: new Map<string, Volta[]>() }));
    const lidos = await lendoGuardado;
    const guardado = new Map(uris.map((uri, i) => [uri, lidos?.[i] ?? null]));

    // com duas edições, cada uma conta as suas audições: a 1ª não muda depois de congelada
    const partes = primeira ? partir(primeira, today, listens) : null;
    const jaTrocou = rows.some((row) => row.dayKey === window.dayKey && row.pulado);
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
      const anterior = rows.findLast((other) => other.albumKey === row.albumKey && other.dayKey < row.dayKey);
      const segunda = segundaChance(anterior);
      // na visita, a última edição pode ser de um dia que já fechou: a manchete é a do placar dele
      const placar = this.visita ? resultFrom(row) : null;
      const headline = placar && edition ? pastManchete(album.title, placar, manchetesDoDisco(album.key), edition.tracks) : edition ? todayHeadline({ title: album.title, tracks: edition.tracks, progress, playing: playing?.index ?? -1, segunda, proprias: manchetesDoDisco(album.key), edicao2: row.slot > 0 })
        : { chapeu: row.slot > 0 ? "2ª edição" : "hoje nas bancas", h: `${album.title} chega *hoje*`, fina: "A edição está saindo da gráfica: a ordem das faixas chega em instantes.", extra: false };
      return {
        dayKey: row.dayKey, date: longDate(row.dayKey), editionNo: editionNo(row),
        slot: row.slot, podeSegunda: Boolean(edition) && row.id === today.id && row.slot < MAX_SLOT && progress.complete,
        podeTrocar: row.id === today.id && progress.heard.length === 0 && !jaTrocou,
        devolvido: row.devolvido, podeDevolver: progress.heard.length > 0, depois: null,
        album: albumOf(album), edition, progress, playing, spotify, headline,
        story, nextGenre, review: reviews.get(album.key) ?? null, originais: edicaoOriginal(album.key), creditos: fichaDe(album.key),
        ganchos: puxarFio(album.key, rows), favoritas: favoritasDoDisco(favoritas.get(album.key) ?? [], edition?.tracks.length ?? 0),
      };
    };
    const atual = montar(today);
    const placarDeHoje = this.visita ? resultFrom(today) : null;
    const todayResult = placarDeHoje ?? (atual.edition ? resultOf(atual.progress, atual.edition.tracks.length) : null);

    const resultFor = (row: Row) => (row.id === today.id ? todayResult : resultFrom(row));

    const month = monthOf(rows, window.dayKey.slice(0, 7), window.dayKey, resultFor, rows[0]?.dayKey ?? null, new Map([...reviews].map(([key, review]) => [key, review.rating])));

    // o disco fecha no dia dele ou depois, quando as voltas completam o que faltava; cada um conta uma vez, na semana em que fechou
    const { hoje: voltasDeHoje, todas } = await voltando;
    const fecharam = fecharamEm(rows, resultFor, todas, window.timezone);
    const contam = [...fecharam.values()].filter((f) => f.conta);
    const season = { semana: semanaDe(contam.map((f) => f.dia), window.dayKey), complete: contam.length, naOrdem: rows.filter((row) => { const r = resultFor(row); return r && fechouNaOrdem(r); }).length };

    const best = new Map<string, { state: AlbumState; artworkUrl: string | null }>();
    for (const row of rows) {
      const state = estadoFinal(resultFor(row), fecharam.get(row.id)), seen = best.get(row.albumKey);
      if (!seen || rank(state) > rank(seen.state)) best.set(row.albumKey, { state, artworkUrl: editionOf(row)?.artworkUrl ?? seen?.artworkUrl ?? null });
    }
    const collections = COLLECTIONS.map((collection) => {
      const albums = collection.albums.map((key) => ({ key, title: classicByKey(key)?.title ?? key, artworkUrl: best.get(key)?.artworkUrl ?? null, state: best.get(key)?.state ?? null }));
      return { key: collection.key, shelf: collection.shelf, name: collection.name, albums,
        pct: Math.round((albums.reduce((sum, item) => sum + albumFraction(item.state), 0) / albums.length) * 100),
        complete: albums.filter((item) => discoFechado(item.state)).length };
    }).sort((x, y) => y.pct - x.pct || y.complete - x.complete);

    // as edições de hoje vão pra pilha pela folha, que sabe qual delas está aberta
    const past = rows.filter((row) => row.dayKey !== window.dayKey).slice(-5).map((row) => {
      const result = resultFrom(row), title = classicByKey(row.albumKey)?.title ?? row.albumKey;
      const manchete = pastManchete(title, result, manchetesDoDisco(row.albumKey)).h.replace(/\*/g, "");
      return { dayKey: row.dayKey, slot: row.slot, day: Number(row.dayKey.slice(8)), editionNo: editionNo(row), albumKey: row.albumKey, title,
        artworkUrl: editionOf(row)?.artworkUrl ?? null, headline: manchete, state: stateOf(result), progress: result ? result.heard / Math.max(1, result.total) : 0, rating: reviews.get(row.albumKey)?.rating ?? null };
    });

    const next = await this.anunciado(rows, cadernos);
    const voltas = voltasDeHoje.map((volta) => {
      const row = rows.find((r) => { const f = r.albumKey === volta.albumKey ? fecharam.get(r.id) : undefined; return f?.depois && f.dia === window.dayKey; });
      return { ...volta, fechou: row ? { dia: row.dayKey, comecado: (resultFrom(row)?.heard ?? 0) > 0 } : null };
    });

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
   * A folha dobrada: só o disco e a manchete, pra home e pro menu. Lê o banco e
   * mais nada: não abre o dia, não fecha os que passaram e não espera provedor.
   * Fica atrás da folha por no máximo uma busca do histórico. null: a edição de
   * hoje ainda não saiu, e quem tira é a folha.
   */
  async chamada(userId: string, now = new Date()): Promise<ClassicChamada | null> {
    // a visita já lê só o banco, com as regras dela do que não pode aparecer
    if (this.visita) return emChamada((await this.view(userId, now)).today);
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    const [deHoje, listens] = await Promise.all([
      prisma.classicDay.findMany({ where: { userId, dayKey: window.dayKey }, orderBy: { slot: "asc" } }),
      this.storedListens(userId, window.start, window.end),
    ]);
    const row = deHoje.at(-1), edition = row && editionOf(row), album = row && classicByKey(row.albumKey);
    if (!row || !edition || !album) return null;
    const anterior = await prisma.classicDay.findFirst({ where: { userId, albumKey: row.albumKey, dayKey: { lt: row.dayKey } }, orderBy: [{ dayKey: "desc" }, { slot: "desc" }], select: { devolvido: true } });
    const primeira = row.slot > 0 ? deHoje.find((other) => other.slot === 0) ?? null : null;
    const todas = comOuvidas(listens, [row, primeira]);
    const progress = dayProgress(edition.tracks, [album.artist, edition.artistName], primeira ? partir(primeira, row, todas).segunda : todas);
    const headline = todayHeadline({ title: album.title, tracks: edition.tracks, progress, playing: -1, segunda: segundaChance(anterior), proprias: manchetesDoDisco(album.key), edicao2: row.slot > 0 });
    return emChamada({ album, edition, headline, progress });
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

  /** O caderno de amanhã: vale pras duas edições do dia, o amanhã é um só. Trocar troca o disco anunciado; no mesmo dia, cada caderno dá sempre o mesmo. */
  async chooseGenre(userId: string, genre: ClassicGenre) {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    // um caderno que o leitor deixou de fora no guia não entra pela porta dos fundos
    const cadernos = cadernosDo(user);
    if (noCaderno(genre, cadernos) !== genre) return false;
    const window = dayWindow(new Date(), user?.timezone);
    await this.ensureToday(userId, window.dayKey, window.timezone);
    const rows = await prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] });
    // pedir o caderno que já está valendo não mexe no que a folha anunciou
    const ultima = rows.at(-1), atual = isGenre(ultima?.nextGenre) ? ultima.nextGenre : "mistura";
    const muda = ultima && genre !== noCaderno(atual, cadernos);
    await prisma.classicDay.updateMany({ where: { userId, dayKey: window.dayKey }, data: { nextGenre: genre, ...(muda ? { anunciado: anunciar(rows, genre, cadernos, await this.voltaram(userId)).key } : {}) } });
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
    const next = await this.anunciado(rows, cadernos), voltaram = await this.voltaram(userId);
    let row: Row;
    try {
      // a 2ª edição e o placar congelado da 1ª entram juntos: um não fica gravado sem o outro
      [row] = await prisma.$transaction([
        prisma.classicDay.create({ data: { userId, dayKey: window.dayKey, slot: today.slot + 1, timezone: window.timezone, albumKey: next.key, genre: nextGenre, nextGenre: today.nextGenre,
          anunciado: anunciar([...rows, { albumKey: next.key, dayKey: window.dayKey }], nextGenre, cadernos, voltaram).key } }),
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
    const rows = this.linhas(await prisma.classicDay.findMany({ where: { userId, dayKey: { gte: `${monthKey}-01`, lte: `${monthKey}-31` } }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] }), now);
    const primeira = await prisma.classicDay.findFirst({ where: { userId }, orderBy: { dayKey: "asc" }, select: { dayKey: true } });
    const ratings = new Map((await prisma.classicReview.findMany({ where: { userId, albumKey: { in: rows.map((row) => row.albumKey) } }, select: { albumKey: true, rating: true } })).map((review) => [review.albumKey, review.rating]));
    return monthOf(rows, monthKey, window.dayKey, resultFrom, primeira?.dayKey ?? null, ratings);
  }

  /** O Spotify da pessoa no Clássico, sozinho: a sala reouvindo um disco antigo precisa saber se dá pra tocar daqui. */
  async contaSpotify(userId: string): Promise<SpotifyConta> {
    return this.spotify.conta(userId).catch(() => null);
  }

  /** A estante: os discos que já saíram, com o melhor estado de cada um, e o de amanhã, lacrado. O resto da fila é surpresa. */
  async estante(userId: string, now = new Date()): Promise<ClassicEstante> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    await this.closePastDays(userId, window.dayKey);
    const rows = this.linhas(await prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] }), now);
    const [reviewRows, voltaRows] = await Promise.all([prisma.classicReview.findMany({ where: { userId } }), prisma.classicVolta.findMany({ where: { userId } })]);
    const reviews = new Map(reviewRows.map((review) => [review.albumKey, review]));
    const diaDe = chaveDoDia(window.timezone);
    const voltasDe = new Map(voltaRows.map((v) => [v.albumKey, this.voltasAte(juntarVoltas(lerVoltas(v.ouvidas), lerVoltas(v.spotify)), now)]));
    const fecharam = fecharamEm(rows, resultFrom, voltasDe, window.timezone);
    const favoritas = await this.favoritasDe(userId);
    const favoritasDaEstante = (key: string) => (favoritas.get(key) ?? []).sort((x, y) => x.faixa - y.faixa).map((f) => ({ i: f.faixa, nome: f.nome, nota: f.nota }));
    const colecao = (key: string) => COLLECTIONS.find((collection) => collection.albums.includes(key))?.name ?? null;
    const minutos = (tracks: ClassicTrack[] | undefined, album: ClassicAlbum) =>
      tracks?.length ? Math.round(tracks.reduce((sum, track) => sum + track.durationSec, 0) / 60) : Math.round(album.tracks * 4.2);

    const discos = new Map<string, ClassicEstante["discos"][number]>();
    for (const row of rows) {
      const album = classicByKey(row.albumKey);
      if (!album) continue;
      const fechou = fecharam.get(row.id), edition = editionOf(row), state = estadoFinal(resultFrom(row), fechou), antes = discos.get(album.key);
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
        fechouEm: fechou?.depois ? fechou.dia : null, devolvido: row.devolvido,
        favoritas: favoritasDaEstante(album.key),
      });
    }

    // o de amanhã, o único da fila que a folha já anunciou
    const album = rows.length ? await this.anunciado(rows, cadernosDo(user)) : null;
    if (album && !discos.has(album.key)) {
      const originais = edicaoOriginal(album.key);
      discos.set(album.key, {
        key: album.key, title: album.title, artist: album.artist, year: album.year, genre: GENRE_LABEL[album.genre], collection: colecao(album.key),
        minutes: minutos(undefined, album), artworkUrl: originais?.frente ?? null, verso: originais?.verso ?? null,
        dentro: originais?.dentro ?? null, dentroDir: originais?.dentroDir ?? null, edicao: originais?.edicao ?? null, why: album.why, faixas: null,
        state: null, rating: null, comment: null, dia: null, lugar: "fila", voltas: null, fechouEm: null, devolvido: false, favoritas: [],
      });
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
    const doDia = this.linhas(await prisma.classicDay.findMany({ where: { userId, dayKey }, orderBy: { slot: "asc" } }), now);
    if (!doDia.length) return [];
    const antes = await prisma.classicDay.count({ where: { userId, dayKey: { lt: dayKey } } });
    const reviews = await this.criticasDe(userId, window, doDia.map((row) => row.albumKey));
    const favoritas = await this.favoritasDe(userId, doDia.map((row) => row.albumKey));
    // o que veio depois: as voltas a cada disco, e se elas completaram o que tinha faltado no dia
    const [todasSaidas, todasSairam, voltaRows] = await Promise.all([
      prisma.classicDay.findMany({ where: { userId, albumKey: { in: doDia.map((row) => row.albumKey) } }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] }),
      prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }], select: { albumKey: true, dayKey: true, slot: true, createdAt: true } }),
      prisma.classicVolta.findMany({ where: { userId, albumKey: { in: doDia.map((row) => row.albumKey) } } }),
    ]);
    const saidas = this.linhas(todasSaidas, now), sairam = todasSairam.filter((row) => !this.recente(row, now));
    const voltas = new Map(voltaRows.map((v) => [v.albumKey, this.voltasAte(juntarVoltas(lerVoltas(v.ouvidas), lerVoltas(v.spotify)), now)]));
    const fecharam = fecharamEm(saidas, resultFrom, voltas, window.timezone), diaDe = chaveDoDia(window.timezone);
    const depoisDe = (row: Row) => {
      const dela = voltas.get(row.albumKey) ?? [], fechou = fecharam.get(row.id), indices = (lista: Volta[]) => [...new Set(lista.map((v) => v.i))].sort((x, y) => x - y);
      return { faixas: indices(dela), hoje: indices(dela.filter((v) => diaDe(v.at) === window.dayKey)), fechouEm: fechou?.depois ? fechou.dia : null };
    };

    // o histórico do dia: recente, com o provedor junto (o sync atrasa); sem resposta dele, o que o banco tem
    const { start, end } = windowOf(dayKey, doDia[0].timezone);
    const recent = Date.now() - end.getTime() < CLOSE_WITH_LIVE_MS;
    const lidas = this.visita ? await this.storedListens(userId, start, this.ate(end, now)) : recent ? await this.closingListens(userId, start, end).catch(() => this.storedListens(userId, start, end)) : await this.storedListens(userId, start, end);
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
        slot: row.slot, podeSegunda: false, podeTrocar: false,
        devolvido: row.devolvido, podeDevolver: progress.heard.length > 0 && saidas.findLast((other) => other.albumKey === row.albumKey)?.id === row.id, depois: depoisDe(row),
        album: albumOf(album), edition, progress, playing: null, spotify: spotifyLink(row),
        headline: pastManchete(album.title, result, manchetesDoDisco(album.key), edition?.tracks ?? []),
        story, nextGenre, review: reviews.get(album.key) ?? null, originais: edicaoOriginal(album.key), creditos: fichaDe(album.key),
        ganchos: puxarFio(album.key, sairam), favoritas: favoritasDoDisco(favoritas.get(album.key) ?? [], edition?.tracks.length ?? 0),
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

  /** A crítica do leitor: só pra um disco que já saiu no jornal dele; mandar de novo reescreve, e com `volta` a anterior fica guardada. */
  async review(userId: string, albumKey: string, critica: Partial<Critica>, volta = false, now = new Date()) {
    const review = cleanReview(critica);
    if (!review) return false;
    const day = await prisma.classicDay.findFirst({ where: { userId, albumKey }, select: { id: true } });
    if (!day) return false;
    const where = { userId_albumKey: { userId, albumKey } };
    // a crítica de uma volta guarda a que valia antes; no mesmo dia, é só uma correção
    if (volta) {
      const [user, antes] = await Promise.all([prisma.user.findUnique({ where: { id: userId }, select: LEITOR }), prisma.classicReview.findUnique({ where })]);
      const window = dayWindow(now, user?.timezone);
      if (antes && chaveDoDia(window.timezone)(antes.createdAt.getTime() / 1000) < window.dayKey) {
        const guardada = { userId, albumKey, rating: antes.rating, comment: antes.comment, familiaridade: antes.familiaridade, contexto: antes.contexto, escritaEm: antes.createdAt };
        // só quem ainda encontra a crítica com a data antiga guarda: dois cliques não viram duas
        await prisma.$transaction(async (tx) => {
          const trocou = await tx.classicReview.updateMany({ where: { id: antes.id, createdAt: antes.createdAt }, data: { ...review, createdAt: now } });
          if (trocou.count) await tx.classicRevisita.create({ data: guardada });
        });
        return true;
      }
    }
    await prisma.classicReview.upsert({ where, create: { userId, albumKey, ...review }, update: review });
    return true;
  }

  /** As críticas do leitor por disco, cada uma com as que ele guardou de antes. */
  private async criticasDe(userId: string, window: { dayKey: string; timezone: string }, albumKeys?: string[]): Promise<Map<string, ClassicReview>> {
    const where = { userId, ...(albumKeys ? { albumKey: { in: albumKeys } } : {}) }, diaDe = chaveDoDia(window.timezone), dia = (at: Date) => diaDe(at.getTime() / 1000);
    const [atuais, antigas] = await Promise.all([prisma.classicReview.findMany({ where }), prisma.classicRevisita.findMany({ where, orderBy: { escritaEm: "desc" } })]);
    // onde e como o dono ouviu não sai pra visita
    const ler = (row: Parameters<typeof lerCritica>[0]) => ({ ...lerCritica(row), ...(this.aoVivo || this.amigo ? {} : { contexto: null }) });
    return new Map(atuais.map((row) => [row.albumKey, {
      ...ler(row), dia: dia(row.createdAt), revisavel: dia(row.createdAt) < window.dayKey,
      anteriores: antigas.filter((antiga) => antiga.albumKey === row.albumKey).map((antiga) => ({ ...ler(antiga), dia: dia(antiga.escritaEm) })),
    }]));
  }

  /**
   * O "ouvi" de quem não tem histórico (o amigo convidado): marca ou desmarca
   * faixas do disco que está na folha hoje, e cada marca vira uma audição.
   * Uma faixa marca na hora; várias de uma vez ("ouvi inteiro") entram
   * emendadas, cada uma começando quando a anterior acabou, terminando agora:
   * é o disco ouvido de uma vez, como o botão diz. Vale pra edição que está na
   * folha (a 1ª, depois da 2ª sair, já fechou a conta) e, com `albumKey`, pra
   * um disco que já passou: aí é uma volta, marcada hoje.
   */
  async marcar(userId: string, faixas: number[], marcada: boolean, now = new Date(), albumKey?: string): Promise<boolean> {
    const user = await prisma.user.findUnique({ where: { id: userId }, select: LEITOR });
    const window = dayWindow(now, user?.timezone);
    const row = await this.currentEdition(userId, window.dayKey, window.timezone);
    if (albumKey !== undefined && albumKey !== row.albumKey) return this.marcarVolta(userId, albumKey, faixas, marcada, window, now);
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

  /** O "reouvi hoje" do amigo num disco que já passou: a marca de hoje vira volta, e completa o disco que tinha ficado pela metade. */
  private async marcarVolta(userId: string, albumKey: string, faixas: number[], marcada: boolean, window: DayWindow, now: Date): Promise<boolean> {
    const saidas = await prisma.classicDay.findMany({ where: { userId, albumKey }, orderBy: [{ dayKey: "desc" }, { slot: "desc" }] });
    const row = saidas.find((r) => editionOf(r)?.tracks.length), edition = row && editionOf(row), album = classicByKey(albumKey);
    // o disco que saiu hoje conta pela folha, não como volta
    if (!edition || !album || saidas[0].dayKey >= window.dayKey) return false;
    const validas = [...new Set(faixas)].filter((i) => Number.isInteger(i) && i >= 0 && i < edition.tracks.length).sort((x, y) => x - y);
    if (!validas.length) return false;
    const deHoje = { userId, albumKey, at: { gte: window.start, lt: window.end } };
    const chave = { userId_albumKey: { userId, albumKey } };
    const guardadas = lerVoltas((await prisma.classicVolta.findUnique({ where: chave }))?.ouvidas);
    let ouvidas: Volta[];
    if (!marcada) {
      await prisma.classicMarca.deleteMany({ where: { ...deHoje, faixa: { in: validas } } });
      const desde = window.start.getTime() / 1000;
      ouvidas = guardadas.filter((v) => v.at < desde || !validas.includes(v.i));
    } else {
      const antes = await prisma.classicMarca.findMany({ where: deHoje, select: { faixa: true, at: true } });
      const ja = new Set(antes.map((marca) => marca.faixa)), novas = validas.filter((i) => !ja.has(i));
      if (!novas.length) return true;
      const ats = horariosDasMarcas(novas.map((i) => edition.tracks[i].durationSec), Math.min(now.getTime(), window.end.getTime() - 1000),
        Math.max(window.start.getTime(), ...antes.map((marca) => marca.at.getTime() + 1000)));
      await prisma.classicMarca.createMany({ data: novas.map((faixa, k) => ({ userId, albumKey, faixa, nome: edition.tracks[faixa].name, artista: edition.artistName || album.artist, at: new Date(ats[k]) })) });
      ouvidas = juntarVoltas(guardadas, novas.map((i, k) => ({ i, at: Math.floor(ats[k] / 1000) })));
    }
    const data = { ouvidas: ouvidas as unknown as Prisma.InputJsonValue };
    await prisma.classicVolta.upsert({ where: chave, create: { userId, albumKey, ...data }, update: data });
    return true;
  }

  /**
   * "Ouvi distraído": o leitor devolve o disco, e ele volta pela repescagem
   * daqui a uma semana ou mais. O placar do dia fica como está, e o disco não
   * soma duas vezes na semana. Só a última vez que ele saiu; dá pra desfazer.
   */
  async devolver(userId: string, albumKey: string, devolvido: boolean): Promise<boolean> {
    const ultima = await prisma.classicDay.findFirst({ where: { userId, albumKey }, orderBy: [{ dayKey: "desc" }, { slot: "desc" }] });
    // sem nenhuma faixa ouvida, ele já volta sozinho: ficou na banca
    if (!ultima || (devolvido && resultFrom(ultima)?.heard === 0)) return false;
    await prisma.classicDay.updateMany({ where: { id: ultima.id }, data: { devolvido } });
    return true;
  }

  /**
   * Outro disco hoje: um que ainda não saiu, sorteado no caderno do dia. Uma
   * vez por dia, e só enquanto o disco de hoje não começou; ouvido pela
   * metade, ele fica. O trocado descansa um mês, e o de amanhã não muda.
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
    const rows = await prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] });
    if (rows.some((row) => row.dayKey === window.dayKey && row.pulado)) return false;
    const cadernos = cadernosDo(user);
    const amanha = await this.anunciado(rows, cadernos);
    const genre: ClassicGenre = noCaderno(isGenre(today.genre) ? today.genre : "mistura", cadernos);
    const album = sortear(genre, historyOf(rows.filter((row) => row.id !== today.id), await this.voltaram(userId)), { hoje: today.albumKey, todayKey: window.dayKey, amanha, cadernos, random });
    if (!album) return false;
    // dois cliques juntos: só o primeiro troca
    const trocou = await prisma.classicDay.updateMany({ where: { id: today.id, albumKey: today.albumKey, pulado: null }, data: { albumKey: album.key, pulado: today.albumKey, edition: Prisma.DbNull, spotify: Prisma.DbNull } });
    return trocou.count > 0;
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
      const rows = await prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] });
      const yesterday = rows.at(-1);
      const cadernos = cadernosDo(await prisma.user.findUnique({ where: { id: userId }, select: { classicCadernos: true } }));
      const genre: ClassicGenre = noCaderno(isGenre(yesterday?.nextGenre) ? yesterday.nextGenre : "mistura", cadernos);
      // sai o que a última folha anunciou, mesmo que o leitor tenha ficado dias sem abrir
      const album = yesterday ? await this.anunciado(rows, cadernos) : pickAlbum(genre, [], null, dayKey, cadernos);
      const anunciado = anunciar([...rows, { albumKey: album.key, dayKey }], "mistura", cadernos, await this.voltaram(userId)).key;
      try {
        row = await prisma.classicDay.create({ data: { userId, dayKey, timezone, albumKey: album.key, genre, anunciado } });
      } catch {
        // duas abas na virada do dia: vale a que gravou primeiro
        row = await prisma.classicDay.findUniqueOrThrow({ where: { userId_dayKey_slot: { userId, dayKey, slot: 0 } } });
      }
    }
    return this.ensureEdition(row);
  }

  /** Os discos que o leitor ouviu depois do dia deles, nem que uma faixa. */
  private async voltaram(userId: string): Promise<Set<string>> {
    const voltas = await prisma.classicVolta.findMany({ where: { userId } });
    return new Set(voltas.filter((v) => lerVoltas(v.ouvidas).length + lerVoltas(v.spotify).length > 0).map((v) => v.albumKey));
  }

  /**
   * O disco anunciado pra amanhã, guardado na última edição quando ela saiu.
   * Só é escolhido de novo se deixou de valer: o leitor tirou o caderno dele
   * no guia, ou o disco saiu do catálogo. Uma edição de antes do anúncio
   * guardado ainda segue a regra antiga, que é a que a folha dela mostrou.
   */
  private async anunciado(rows: Row[], cadernos: AlbumGenre[]): Promise<ClassicAlbum> {
    const ultima = rows.at(-1)!;
    const guardado = ultima.anunciado ? classicByKey(ultima.anunciado) : null;
    if (guardado && (!cadernos.length || cadernos.includes(guardado.genre))) return guardado;
    const genre: ClassicGenre = isGenre(ultima.nextGenre) ? ultima.nextGenre : "mistura";
    const album = anunciar(rows, genre, cadernos, await this.voltaram(ultima.userId), ultima.anunciado ? proximoDisco : proximoDiscoAntigo);
    if (this.visita) return album;
    const saved = await prisma.classicDay.updateMany({ where: { id: ultima.id, anunciado: ultima.anunciado ?? null }, data: { anunciado: album.key } });
    if (saved.count) return album;
    // outra visita anunciou antes: vale o dela
    const agora = await prisma.classicDay.findUnique({ where: { id: ultima.id } });
    return (agora?.anunciado && classicByKey(agora.anunciado)) || album;
  }

  /**
   * A edição do catálogo pro disco da linha, uma vez; sem catálogo, fica pra
   * próxima visita. Só grava se a linha ainda é do mesmo disco: um "outro disco"
   * no meio da busca não herda as faixas do anterior.
   */
  private async ensureEdition(row: Row): Promise<Row> {
    if (row.edition) return row;
    const album = classicByKey(row.albumKey);
    // o amigo pega a edição que o disco já teve noutra jornada: sem ir ao catálogo
    const guardada = this.amigo && album ? await this.edicaoGuardada(row.albumKey) : null;
    const procurar = album && !((semEdicaoAte.get(album.key) ?? 0) > Date.now());
    const edition = guardada?.edition ?? (procurar ? await this.resolveEdition(album).catch(() => null) : null);
    // só o disco sem número conferido: nos outros, a falta é da rede, e a próxima folha tenta de novo
    if (!edition && procurar && !edicaoApple(album.key)) semEdicaoAte.set(album.key, Date.now() + SEM_EDICAO_MS);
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

  /**
   * A edição do disco na Apple: a conferida à mão, quando tem; senão a busca,
   * com o tamanho original e o título igual primeiro. Faixas-bônus no fim ficam de fora.
   */
  async resolveEdition(album: ClassicAlbum): Promise<ClassicEdition | null> {
    const faixas = async (id: string) => {
      const edition = await this.catalog.lookupEdition(id, { soMusicas: true });
      // o disco que a Apple manda pela metade não vale: só o item a mais que não é música pode faltar
      return edition && (edition.tracks.length === edition.album.trackCount || edition.tracks.length >= album.tracks) ? edition : null;
    };
    const daEdicao = (edition: AlbumEdition): ClassicEdition => ({
      collectionId: edition.album.collectionId, albumName: edition.album.albumName, artistName: edition.album.artistName,
      artworkUrl: edition.album.artworkUrl, sourceUrl: edition.album.sourceUrl, tracks: originalTracks(edition.tracks, album.tracks, !sameRecordingText(edition.album.albumName, album.title), album.discs ?? 1, [album.artist, edition.album.artistName]),
    });
    const conferida = edicaoApple(album.key), certa = conferida ? await faixas(conferida) : null;
    if (certa?.tracks.length) return daEdicao(certa);
    // um single com o nome do disco ("Chega de Saudade") não é o disco
    // nem remix, ao vivo ou tributo com o mesmo nome: esses trocam as faixas do disco
    const marca = album.live ? OUTRO_SEM_VIVO : OUTRO_DISCO;
    const outro = (name: string) => marca.test(name) && !marca.test(album.title);
    const whole = (rows: Awaited<ReturnType<AlbumEditionProvider["searchEditions"]>>) => rows.filter((row) => row.trackCount >= Math.ceil(album.tracks * 0.6) && !outro(row.albumName));
    let found = whole(await this.catalog.searchEditions(album.artist, album.title, { anyEdition: true }));
    // a versão censurada troca as faixas por "radio edit" e às vezes tira algumas; a remixada anos depois também não é o disco que saiu
    const segunda = (row: { explicitness?: string | null; albumName: string }) => Number(row.explicitness === "cleaned") * 2 + Number(REMIXADO.test(row.albumName) && !REMIXADO.test(album.title));
    // sem uma edição boa na busca, vale olhar a discografia inteira
    if (!found.some((row) => !segunda(row)) && this.catalog.artistEditions) {
      const naDiscografia = whole(await this.catalog.artistEditions(album.artist, album.title));
      found = [...new Map([...found, ...naDiscografia].map((row) => [row.collectionId, row])).values()];
    }
    // o tamanho original primeiro (é o sinal mais forte da ordem de faixas do disco), depois o título escrito igual
    const ranked = [...found].sort((x, y) =>
      segunda(x) - segunda(y)
      || Math.abs(x.trackCount - album.tracks) - Math.abs(y.trackCount - album.tracks)
      // "Cartola" de 1974 e "Cartola" de 1976: o ano desempata
      || Number(anoDe(y.releaseDate) === album.year) - Number(anoDe(x.releaseDate) === album.year)
      || Number(sameRecordingText(y.albumName, album.title)) - Number(sameRecordingText(x.albumName, album.title)));
    for (const summary of ranked.slice(0, 3)) {
      const edition = await faixas(summary.collectionId);
      if (!edition?.tracks.length) continue;
      // o nome engana, as faixas não: metade delas remixada é outro disco. Só as que ficam: o disco 2 de demos já saiu no corte
      const pronta = daEdicao(edition);
      if (pronta.tracks.filter((track) => outro(track.name)).length > pronta.tracks.length / 2) continue;
      return pronta;
    }
    return null;
  }

  /**
   * Os dias que passaram sem as faixas (a Apple não achava o disco) ganham a
   * edição e voltam pra conta: tinham fechado em zero por não ter o que contar,
   * e a próxima folha fecha de novo. É trabalho da rotina, de qualquer leitor,
   * uns poucos por vez: na visita, seguraria a folha na fila da Apple. Só os
   * discos com número conferido; os outros a loja não tem.
   */
  async completarDias(limite = 3, now = new Date()): Promise<{ completados: number }> {
    const vazios = await prisma.classicDay.findMany({ where: { edition: { equals: Prisma.DbNull } }, orderBy: [{ dayKey: "desc" }, { slot: "desc" }], take: 200 });
    const passados = vazios.filter((row) => edicaoApple(row.albumKey) && row.dayKey < dayWindow(now, row.timezone).dayKey).slice(0, limite);
    let completados = 0;
    for (const row of passados) {
      if (!editionOf(await this.ensureEdition(row))) continue;
      await prisma.classicDay.updateMany({ where: { id: row.id, albumKey: row.albumKey, NOT: { result: { equals: Prisma.DbNull } } }, data: { result: Prisma.DbNull } });
      completados++;
    }
    return { completados };
  }

  /** Fecha os dias que passaram: o progresso daquele dia, contado uma vez e guardado. */
  private async closePastDays(userId: string, todayKey: string) {
    if (this.visita) return;
    const open = await prisma.classicDay.findMany({ where: { userId, result: { equals: Prisma.DbNull }, dayKey: { lt: todayKey } } });
    // cada dia fecha sozinho: juntos, a folha espera o provedor uma vez, não uma por dia
    await Promise.all(open.map(async (row) => {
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
        if (!listens) return;
        const primeira = row.slot > 0 ? await prisma.classicDay.findUnique({ where: { userId_dayKey_slot: { userId, dayKey: row.dayKey, slot: 0 } } }) : null;
        listens = comOuvidas(listens, [row, primeira]);
        // a 2ª edição conta só o que veio depois da faixa que fechou a 1ª
        if (primeira) listens = partir(primeira, row, listens).segunda;
        result = resultOf(dayProgress(edition.tracks, [album.artist, edition.artistName], listens), edition.tracks.length);
      }
      // duas visitas fechando o mesmo dia: vale a primeira, a outra não sobrescreve
      await prisma.classicDay.updateMany({ where: { id: row.id, result: { equals: Prisma.DbNull } }, data: { result: result as unknown as Prisma.InputJsonValue } });
    }));
    await this.recontar(userId, todayKey);
  }

  /**
   * Os dias fechados por uma conta mais velha, recontados uma vez com as
   * audições guardadas. Só o disco que fechou inteiro sem tacada pode mudar
   * (a tocada repetida derrubava a tacada). O que ficou pela metade ganha quais
   * faixas foram ouvidas, com o mesmo placar; o resto, só a versão nova.
   */
  private async recontar(userId: string, todayKey: string) {
    const fechados = await prisma.classicDay.findMany({ where: { userId, dayKey: { lt: todayKey }, NOT: { result: { equals: Prisma.DbNull } } }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }] });
    for (const row of fechados) {
      const guardado = resultFrom(row);
      if (!guardado || (guardado.contagem ?? 1) >= CONTAGEM) continue;
      let novo: DayResult = { ...guardado, contagem: CONTAGEM };
      const edition = editionOf(row), album = classicByKey(row.albumKey);
      const reler = (guardado.contagem ?? 1) < 2 && guardado.complete && !guardado.tacada;
      const preencher = !guardado.complete && guardado.heard > 0 && !guardado.ouvidas;
      if ((reler || preencher) && edition?.tracks.length && album) {
        const { start, end } = windowOf(row.dayKey, row.timezone);
        const irmas = fechados.filter((other) => other.dayKey === row.dayKey && other.id !== row.id);
        const primeira = row.slot > 0 ? irmas.find((other) => other.slot === 0) ?? null : null;
        const seguinte = irmas.find((other) => other.slot === row.slot + 1) ?? null;
        let listens = comOuvidas(await this.storedListens(userId, start, end), [row, primeira]);
        // a 2ª edição conta o que veio depois de a 1ª fechar; a edição que teve uma seguinte, o que veio antes de ela sair
        if (primeira) listens = partir(primeira, row, listens).segunda;
        if (seguinte) listens = listens.filter((listen) => listen.at < Math.floor(seguinte.createdAt.getTime() / 1000));
        const lido = resultOf(dayProgress(edition.tracks, [album.artist, edition.artistName], listens), edition.tracks.length);
        novo = reler ? recontado(guardado, lido) : comFaixas(guardado, lido);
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
   * Spotify saem ao desconectar) e devolve os discos que voltaram hoje, e
   * todas as voltas de cada disco. As do amigo já entram quando ele marca.
   */
  private async guardarVoltas(userId: string, rows: Row[], hoje: Listen[], plays: SpotifyPlay[] | null, window: DayWindow, now: Date): Promise<{ hoje: Array<Omit<ClassicsView["voltas"][number], "fechou">>; todas: Map<string, Volta[]> }> {
    const deHoje = new Set(rows.filter((row) => row.dayKey === window.dayKey).map((row) => row.albumKey));
    const ultimo = new Map<string, Row>();
    for (const row of rows) if (row.dayKey < window.dayKey && !deHoje.has(row.albumKey)) ultimo.set(row.albumKey, row);
    const discos: DiscoPassado[] = [];
    for (const row of ultimo.values()) {
      const edition = editionOf(row), album = classicByKey(row.albumKey);
      if (!edition?.tracks.length || !album) continue;
      discos.push({ albumKey: album.key, tracks: edition.tracks, artists: [album.artist, edition.artistName], depoisDe: Math.floor(windowOf(row.dayKey, row.timezone).end.getTime() / 1000) });
    }
    if (!discos.length) return { hoje: [], todas: new Map() };
    // uma semana pra trás, ou desde a última folha aberta: quem ficou dias fora não perde as voltas do meio
    const anterior = rows.findLast((row) => row.dayKey < window.dayKey);
    const desde = Math.max(now.getTime() - 90 * 86_400_000, Math.min(now.getTime() - 7 * 86_400_000, anterior ? windowOf(anterior.dayKey, anterior.timezone).start.getTime() : Infinity));
    const [semana, guardadas] = await Promise.all([
      this.amigo ? [] : this.storedListens(userId, new Date(desde), this.ate(now, now)),
      prisma.classicVolta.findMany({ where: { userId } }),
    ]);
    const doHistorico = this.amigo ? new Map<string, Volta[]>() : acharVoltas(discos, [...semana, ...hoje]);
    const doSpotify = acharVoltas(discos, (plays ?? []).map((play) => ({ artist: play.artist, track: play.track, at: play.at })));
    const porDisco = new Map(guardadas.map((v) => [v.albumKey, v]));
    const todas = new Map<string, Volta[]>(guardadas.map((v) => [v.albumKey, this.voltasAte(juntarVoltas(lerVoltas(v.ouvidas), lerVoltas(v.spotify)), now)]));
    await Promise.all(discos.map(async (disco) => {
      const antes = porDisco.get(disco.albumKey);
      const hist0 = lerVoltas(antes?.ouvidas), spot0 = lerVoltas(antes?.spotify);
      const hist1 = juntarVoltas(hist0, doHistorico.get(disco.albumKey) ?? []), spot1 = juntarVoltas(spot0, doSpotify.get(disco.albumKey) ?? []);
      todas.set(disco.albumKey, this.voltasAte(juntarVoltas(hist1, spot1), now));
      if (this.visita || (hist1.length === hist0.length && spot1.length === spot0.length)) return;
      // o Spotify desconectado no meio da visita: o que veio de lá não entra
      const spotify = spot1.length > spot0.length && !(await prisma.providerConnection.findFirst({ where: { userId, provider: "spotify" }, select: { id: true } })) ? spot0 : spot1;
      const data = { ouvidas: hist1 as unknown as Prisma.InputJsonValue, spotify: spotify as unknown as Prisma.InputJsonValue };
      await prisma.classicVolta.upsert({ where: { userId_albumKey: { userId, albumKey: disco.albumKey } }, create: { userId, albumKey: disco.albumKey, ...data }, update: data });
    }));
    const diaDe = chaveDoDia(window.timezone);
    const voltaram = discos.flatMap((disco) => {
      const hojeDele = (todas.get(disco.albumKey) ?? []).filter((v) => diaDe(v.at) === window.dayKey);
      if (!hojeDele.length) return [];
      const faixas = new Set(hojeDele.map((v) => v.i)).size, row = ultimo.get(disco.albumKey)!;
      return [{ albumKey: disco.albumKey, title: classicByKey(disco.albumKey)?.title ?? disco.albumKey, artworkUrl: editionOf(row)?.artworkUrl ?? null, faixas, inteiro: faixas >= disco.tracks.length, ultima: Math.max(...hojeDele.map((v) => v.at)) }];
    }).sort((x, y) => y.ultima - x.ultima).map(({ ultima: _ultima, ...volta }) => volta);
    return { hoje: voltaram, todas };
  }

  private async storedListens(userId: string, start: Date, end: Date): Promise<Listen[]> {
    // o amigo não tem histórico: as audições dele são o "ouvi" que ele marcou
    if (this.amigo) {
      const marcas = await prisma.classicMarca.findMany({ where: { userId, at: { gte: start, lt: end } }, select: { albumKey: true, artista: true, nome: true, at: true } });
      if (!marcas.length) return [];
      // a marca num disco que já passou é volta: não conta no dia de um disco com a mesma música
      const saidas = await prisma.classicDay.findMany({ where: { userId, albumKey: { in: [...new Set(marcas.map((marca) => marca.albumKey))] } }, select: { albumKey: true, dayKey: true, timezone: true } });
      const doDia = marcas.filter((marca) => saidas.some((row) => row.albumKey === marca.albumKey && chaveDoDia(row.timezone)(marca.at.getTime() / 1000) === row.dayKey));
      return doDia.map((marca) => ({ artist: marca.artista, track: marca.nome, at: Math.floor(marca.at.getTime() / 1000) }));
    }
    const events = await prisma.listeningEvent.findMany({ where: { userId, playedAt: { gte: start, lt: end } }, select: { rawArtistName: true, rawTrackName: true, playedAt: true } });
    return events.map((event) => ({ artist: event.rawArtistName, track: event.rawTrackName, at: Math.floor(event.playedAt.getTime() / 1000) }));
  }

  /** Hoje: o que já está no banco e o que o provedor tem de mais novo, sem duplicar; `liveOk` diz se o provedor respondeu. */
  private async dayListens(userId: string, start: Date, end: Date): Promise<{ listens: Listen[]; liveOk: boolean }> {
    const stored = await this.storedListens(userId, start, end);
    // a visita fica com o que o banco tem: perguntar ao provedor contaria o que toca agora
    if (this.visita) return { listens: stored, liveOk: true };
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

/** Por que o disco voltou às bancas: o leitor devolveu, ou ficou na banca; null na estreia. */
const segundaChance = (anterior: { devolvido: boolean } | null | undefined) => (!anterior ? null : anterior.devolvido ? "pedido" as const : "banca" as const);

const emChamada = ({ album, edition, headline, progress }: { album: { title: string }; edition: ClassicEdition | null; headline: ClassicsView["today"]["headline"]; progress: ClassicsView["today"]["progress"] }): ClassicChamada => ({
  title: album.title, artworkUrl: edition?.artworkUrl ?? null, chapeu: headline.chapeu, h: headline.h,
  ouvidas: progress.heard.length, total: edition?.tracks.length ?? 0, inteiro: progress.complete, tacada: progress.tacada,
});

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

function historyOf(rows: NaFila[], voltaram: ReadonlySet<string>): PickHistory[] {
  return rows.map((row) => ({ albumKey: row.albumKey, dayKey: row.dayKey, heard: (row.result as DayResult | null | undefined)?.heard ?? null, pulado: row.pulado, devolvido: row.devolvido, voltou: voltaram.has(row.albumKey) }));
}

/** O que a fila lê de uma edição; a que está saindo agora ainda não tem placar. */
type NaFila = Pick<Row, "albumKey" | "dayKey"> & Partial<Pick<Row, "result" | "pulado" | "devolvido">>;

/** O disco que a última edição da lista anuncia pro dia seguinte. `rows` da mais antiga pra mais nova. */
function anunciar(rows: NaFila[], genre: ClassicGenre, cadernos: AlbumGenre[], voltaram: ReadonlySet<string>, regra = proximoDisco): ClassicAlbum {
  const ultima = rows.at(-1)!;
  return regra(historyOf(rows, voltaram), genre, classicByKey(ultima.albumKey)?.genre ?? null, ultima.dayKey, cadernos);
}

/** Os ganchos de um disco com os que já saíram pro leitor, cada um com a última edição em que dá pra reler. */
function puxarFio(albumKey: string, saidas: ReadonlyArray<{ albumKey: string; dayKey: string; slot: number }>): ClassicsView["today"]["ganchos"] {
  const titulo = (key: string) => classicByKey(key)?.title ?? key;
  return ganchosDe(albumKey, new Set(saidas.map((row) => row.albumKey))).map((gancho) => ({
    frase: gancho.frase, de: gancho.de === albumKey ? null : titulo(gancho.de),
    discos: gancho.discos.map((key) => { const row = saidas.findLast((saida) => saida.albumKey === key)!; return { title: titulo(key), dayKey: row.dayKey, slot: row.slot }; }),
  }));
}

/** As edições que fecharam e quando, pelo placar do dia e pelas voltas. `rows` da mais antiga pra mais nova. */
function fecharamEm(rows: Row[], resultFor: (row: Row) => DayResult | null, voltas: Map<string, Volta[]>, timezone: string): Map<string, Fechamento> {
  return fechamentos(rows.map((row) => {
    const result = resultFor(row);
    return { id: row.id, albumKey: row.albumKey, dayKey: row.dayKey, ouvidas: result?.ouvidas ?? [], total: editionOf(row)?.tracks.length ?? 0, completo: result?.complete ?? false, devolvido: row.devolvido };
  }), voltas, chaveDoDia(timezone));
}
/** O estado do disco com o que veio depois: o que as voltas completaram está inteiro. */
const estadoFinal = (result: DayResult | null, fechou: Fechamento | undefined): AlbumState => (fechou?.depois ? "inteiro" : stateOf(result));

/** O calendário de um mês: o disco do dia em cada quadradinho; a 2ª edição vem junto, pra ir encostada nele. */
function monthOf(rows: Row[], monthKey: string, todayKey: string, resultFor: (row: Row) => DayResult | null, primeiroDia: string | null, ratings: Map<string, number | null> = new Map()): ClassicMonth {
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
