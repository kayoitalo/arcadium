import { prisma } from "@/lib/db/prisma";
import { previewPath } from "@/lib/music/preview-path";
import { formatGenre } from "@/lib/format/genre";
import { AIAnalysisService } from "@/modules/ai-analysis/application/ai-analysis-service";
import { cortada, describeGap, findBinge, findLateNight, findOutliers, localClock } from "@/modules/ai-analysis/application/listening-signals";
import type { ProfileNarrative } from "@/modules/ai-analysis/domain/ai-analysis.types";
import { audicoesDoDia, semODia, voltaDaSemana, type AudicaoDoDia } from "@/modules/classics/application/escuta";
import { ItunesPreviewAdapter } from "@/modules/recommendations/infrastructure/itunes-preview-adapter";
import { fallbackCover } from "./cover-fallback";
import { loadArtistGenres } from "@/modules/statistics/application/artist-genres";
import { decadeDistribution } from "@/modules/statistics/application/decades";
import { getPeriodRanges, type PeriodKey } from "@/modules/statistics/application/overview-service";
import { momentoDaVolta } from "../domain/volta";
import { countsNewArtists, rankedUnit, unitsAgree } from "@/modules/conversation/domain/fact-check";
import type {
  ConversationCover,
  ConversationMoment,
  ConversationView,
  Evidence,
  EvidenceKind,
  ListeningStep,
  RankRow,
  TransitionSide,
} from "../domain/conversation.types";
import {
  byCitation,
  claimedCounts,
  claimedShares,
  claimsAgree,
  decadesIn,
  focusIn,
  formatDay,
  formatWhen,
  loopRun,
  mentions,
  normalize,
  observedGap,
  pickTransition,
  selectMoments,
  weightyDecades,
  subjectsOf,
  windowLabel,
} from "../domain/matching";

/*
 * A conversa da tela inicial. Lê as leituras já escritas de cada janela
 * (nunca gera nada aqui) e, para cada uma, procura no banco a prova que
 * ela cita. O que não se prova não entra:
 * - frase sem prova achável;
 * - "voltou depois de X" que atravessa um buraco no histórico, ou de
 *   quem nunca tinha tocado antes;
 * - "N vezes" ou "N%" que não bate com o número da prova.
 *
 * A prova é medida na janela que a leitura viu (até o pacote ser escrito):
 * o número da frase e o da tela são o mesmo número.
 */

/**
 * A conversa da tela inicial só fala do que muda: o dia, a semana e o mês. O que
 * quase não muda (o ano, tudo) é escrito uma vez por mês e mora no retrato —
 * na tela inicial, repetia o mesmo assunto por semanas.
 */
export type ConversationScope = "recent" | "lasting";
const PERIODS: Record<ConversationScope, PeriodKey[]> = { recent: ["1d", "7d", "30d"], lasting: ["1y", "all"] };
/** Assuntos por janela: dois de cada, para o dia, a semana e o mês caberem nos seis do fio. */
const PER_PERIOD = 2;
/** Madrugada e maratona só são escritas para o dia e a semana (profile-builder). */
const DAILY: PeriodKey[] = ["1d", "7d"];
/** Quantas audições da madrugada a prova lista. */
const NIGHT_STEPS = 6;
/** Os mesmos limites de quem escreve (profile-builder): a prova mede o que a leitura viu. */
const COMEBACK_GAP_DAYS = 90;
const DOMINANT_GENRES = 5;
/** Menos que isso, o primeiro de uma lista não é prova de nada. */
const MIN_RANKING_PLAYS = 3;
const TOP_ARTISTS = 10;
/** Linhas de lista na prova; a tela mostra 5 e "me mostra mais" abre o resto. */
const ROWS = 10;
/** Abaixo disso o retrato das décadas é parcial demais para ser prova. */
const MIN_DECADE_COVERAGE = 20;
/** A mesma conversa serve visitas seguidas; o pacote muda de hora em hora. */
const CACHE_MS = 10 * 60 * 1000;

const previews = new ItunesPreviewAdapter();
const cache = new Map<string, { at: number; value: ConversationView }>();

/** Capa do Last.fm vem em 300px; a mesma CDN serve 600, que é o que a tela pede. */
function sharpCover(url: string | null | undefined): string | null {
  if (!url) return null;
  return url.replace("/i/u/300x300/", "/i/u/600x600/");
}

const fieldsOf = (reading: ProfileNarrative) => [reading.headline, reading.narrative, reading.insight];
const textOf = (reading: ProfileNarrative) => fieldsOf(reading).join(" ");
const minuteOf = (date: Date) => Math.floor(date.getTime() / 60_000);
const percent = (part: number, whole: number) => (whole > 0 ? Number(((part / whole) * 100).toFixed(1)) : 0);

interface Candidate {
  period: PeriodKey;
  kind: EvidenceKind;
  reading: ProfileNarrative;
  evidence: Evidence;
}

/**
 * Tudo que uma visita consulta sobre um período fica aqui, para não repetir
 * consulta. A janela é a que a leitura viu: termina quando o pacote foi
 * escrito, não agora. Senão o "41%" dele vira "39,2%" na prova só porque a
 * semana andou. O disco do dia do Clássico fica fora, como nos fatos que a
 * leitura recebeu.
 */
interface PlayedEvent { id: string; artist: string; track: string; playedAt: Date; albumId: string | null; trackId: string | null }
class PeriodData {
  private events?: Promise<PlayedEvent[]>;
  private tops = new Map<string, Promise<RankRow[]>>();
  private everyone?: Promise<Array<{ name: string; plays: number }>>;

  constructor(
    readonly userId: string,
    readonly period: PeriodKey,
    readonly asOf: Date,
    readonly doDia: AudicaoDoDia[],
  ) {}

  get where() {
    return { ...this.tudo, ...semODia(this.doDia) };
  }

  /** Com o disco do dia: só pra saber o que veio logo depois do quê. */
  private get tudo() {
    const { current } = getPeriodRanges(this.period, this.asOf);
    return this.period === "all"
      ? { userId: this.userId, playedAt: { lte: current.end } }
      : { userId: this.userId, playedAt: { gte: current.start, lte: current.end } };
  }

  get start(): Date {
    return getPeriodRanges(this.period, this.asOf).current.start;
  }

  /** As audições em ordem, sem o disco do dia. */
  async orderedEvents() {
    const fora = new Set(this.doDia.map((play) => play.id));
    return (await this.allEvents()).filter((event) => !fora.has(event.id));
  }

  /** As mesmas, com um vazio onde tocou o disco do dia: sem ele, duas músicas que o disco separava pareceriam seguidas. */
  async sequence() {
    const fora = new Set(this.doDia.map((play) => play.id));
    return (await this.allEvents()).map((event) => (fora.has(event.id) ? { ...event, artist: "", track: `#${event.id}` } : event));
  }

  private allEvents() {
    this.events ??= prisma.listeningEvent
      .findMany({
        where: this.tudo,
        orderBy: { playedAt: "asc" },
        select: { id: true, rawArtistName: true, rawTrackName: true, playedAt: true, albumId: true, trackId: true },
      })
      .then((rows) =>
        rows.map((row) => ({
          id: row.id,
          artist: row.rawArtistName,
          track: row.rawTrackName,
          playedAt: row.playedAt,
          albumId: row.albumId,
          trackId: row.trackId,
        })),
      );
    return this.events;
  }

  top(unit: "track" | "album" | "artist"): Promise<RankRow[]> {
    let rows = this.tops.get(unit);
    if (!rows) {
      rows =
        unit === "artist"
          ? prisma.listeningEvent
              .groupBy({ by: ["rawArtistName"], where: this.where, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: ROWS })
              .then((found) => found.map((row) => ({ label: row.rawArtistName, sub: "", plays: row._count.id })))
          : unit === "track"
            ? prisma.listeningEvent
                .groupBy({
                  by: ["rawArtistName", "rawTrackName"],
                  where: this.where,
                  _count: { id: true },
                  orderBy: { _count: { id: "desc" } },
                  take: ROWS,
                })
                .then((found) => found.map((row) => ({ label: row.rawTrackName, sub: row.rawArtistName, plays: row._count.id })))
            : prisma.listeningEvent
                .groupBy({
                  by: ["rawArtistName", "rawAlbumName"],
                  where: { ...this.where, NOT: { rawAlbumName: null } },
                  _count: { id: true },
                  orderBy: { _count: { id: "desc" } },
                  take: ROWS,
                })
                .then((found) =>
                  found.map((row) => ({ label: row.rawAlbumName ?? "", sub: row.rawArtistName, plays: row._count.id })),
                );
      this.tops.set(unit, rows);
    }
    return rows;
  }

  /** Todos os artistas da janela, do que mais tocou para o que menos: a volta e a surpresa moram fora do topo. */
  artists() {
    this.everyone ??= prisma.listeningEvent
      .groupBy({ by: ["rawArtistName"], where: this.where, _count: { id: true }, orderBy: { _count: { id: "desc" } } })
      .then((rows) => rows.map((row) => ({ name: row.rawArtistName, plays: row._count.id })));
    return this.everyone;
  }

  async total(): Promise<number> {
    return prisma.listeningEvent.count({ where: this.where });
  }

  async artistPlays(artist: string): Promise<number> {
    return prisma.listeningEvent.count({ where: { ...this.where, rawArtistName: artist } });
  }
}

/** Quanto a conversa espera uma prévia que ainda não foi achada: a busca anda na fila da Apple, uma a cada 3 s. Passou, a tela sai sem ela, e a busca que segue serve a próxima visita. */
const PREVIA_PRAZO_MS = 2_000;

/** Known tracks are revalidated on play; old stored URLs do not prove version. */
async function previewFor(trackId: string | null, artist: string, track: string) {
  if (trackId) return { url: previewPath(trackId), artworkUrl: null as string | null };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const prazo = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), PREVIA_PRAZO_MS); });
  const found = await Promise.race([previews.findPreview(artist, track, { anyEdition: true }).catch(() => null), prazo]).finally(() => clearTimeout(timer));
  return { url: found?.url ?? null, artworkUrl: found?.artworkUrl ?? null };
}

/** A capa salva do disco; sem ela, a reserva do catálogo da Apple, que fica gravada para a próxima visita. */
async function coverOf(albumId: string | null, artist: string, track: string | null): Promise<{ url: string | null; title: string | null }> {
  if (!albumId) return { url: null, title: null };
  const album = await prisma.album.findUnique({ where: { id: albumId }, select: { coverUrl: true, name: true } });
  if (!album) return { url: null, title: null };
  if (album.coverUrl) return { url: sharpCover(album.coverUrl), title: album.name };
  return { url: await fallbackCover(albumId, artist, album.name, track), title: album.name };
}

/** A capa e a prévia de um artista na janela: a faixa citada, ou a que mais tocou dele. */
async function mediaFor(data: PeriodData, artist: string, track: string | null) {
  const scope = { ...data.where, rawArtistName: artist, ...(track ? { rawTrackName: track } : {}) };
  const [albumRow] = await prisma.listeningEvent.groupBy({
    by: ["albumId"],
    where: { ...scope, NOT: { albumId: null } },
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
    take: 1,
  });
  const previewTrack =
    track ??
    (
      await prisma.listeningEvent.groupBy({
        by: ["rawTrackName"],
        where: scope,
        _count: { id: true },
        orderBy: { _count: { id: "desc" } },
        take: 1,
      })
    )[0]?.rawTrackName ??
    null;
  const trackEvent = previewTrack
    ? await prisma.listeningEvent.findFirst({
        where: { userId: data.userId, rawArtistName: artist, rawTrackName: previewTrack, NOT: { trackId: null } },
        orderBy: { playedAt: "desc" },
        select: { trackId: true },
      })
    : null;
  const [cover, preview] = await Promise.all([
    coverOf(albumRow?.albumId ?? null, artist, previewTrack),
    previewTrack ? previewFor(trackEvent?.trackId ?? null, artist, previewTrack) : Promise.resolve({ url: null, artworkUrl: null }),
  ]);
  const view: ConversationCover = { url: cover.url ?? preview.artworkUrl, title: cover.title ?? previewTrack ?? artist, artist };
  return { cover: view, previewUrl: preview.url, previewTrack };
}

/** A faixa que tocou várias vezes seguidas: a sequência de verdade, com a hora de cada vez. */
async function loopEvidence(data: PeriodData, reading: ProfileNarrative, timeZone: string): Promise<Evidence | null> {
  const [events, sequence] = await Promise.all([data.orderedEvents(), data.sequence()]);
  const run = loopRun(sequence);
  if (!run) return null;
  const { artist, track } = sequence[run.start];
  const text = textOf(reading);
  if (!mentions(text, track) && !mentions(text, artist)) return null;

  const trackPlays = events.filter((event) => event.artist === artist && event.track === track).length;
  const artistPlays = events.filter((event) => event.artist === artist).length;
  if (!claimsAgree(claimedCounts(text), [run.times, trackPlays, artistPlays, events.length])) return null;
  if (!claimsAgree(claimedShares(text), [percent(trackPlays, events.length), percent(artistPlays, events.length)])) return null;

  const media = await mediaFor(data, artist, track);
  return {
    kind: "loop",
    lastAt: sequence[run.start + run.times - 1].playedAt.toISOString(),
    artist,
    track,
    times: run.times,
    plays: sequence.slice(run.start, run.start + run.times).map((event) => formatWhen(event.playedAt, timeZone)),
    cover: media.cover,
    previewUrl: media.previewUrl,
  };
}

/** Quem voltou depois de um sumiço: a última audição antes e a primeira da volta. */
async function comebackEvidence(
  data: PeriodData,
  reading: ProfileNarrative,
  timeZone: string,
  monthly: () => Promise<Map<string, number>>,
): Promise<Evidence | null> {
  // em "tudo" não existe um antes de onde voltar
  if (data.period === "all") return null;
  const text = textOf(reading);
  // na ordem em que a leitura fala deles, como na estreia
  const cited = byCitation((await data.artists()).filter((artist) => mentions(text, artist.name)), reading.headline, text);
  for (const artist of cited) {
    const last = await prisma.listeningEvent.findFirst({
      where: { userId: data.userId, rawArtistName: artist.name, playedAt: { lt: data.start } },
      orderBy: { playedAt: "desc" },
      select: { playedAt: true },
    });
    if (!last) continue;
    const daysAway = Math.floor((data.start.getTime() - last.playedAt.getTime()) / 86_400_000);
    if (daysAway < COMEBACK_GAP_DAYS || !observedGap(await monthly(), last.playedAt, data.start)) continue;
    const first = await prisma.listeningEvent.findFirst({
      where: { ...data.where, rawArtistName: artist.name },
      orderBy: { playedAt: "asc" },
      select: { playedAt: true },
    });
    // o disco do dia trouxe antes: o sumiço acabou nele, e não foi volta da pessoa
    if (!first || data.doDia.some((play) => play.artist === artist.name && play.at >= data.start && play.at < first.playedAt)) continue;

    const total = await data.total();
    if (!claimsAgree(claimedCounts(text), [artist.plays, total])) return null;
    if (!claimsAgree(claimedShares(text), [percent(artist.plays, total)])) return null;
    const media = await mediaFor(data, artist.name, null);
    return {
      kind: "comeback",
      lastAt: first.playedAt.toISOString(),
      artist: artist.name,
      awayFor: describeGap(daysAway),
      lastBefore: formatDay(last.playedAt, timeZone),
      firstBack: formatDay(first.playedAt, timeZone),
      plays: artist.plays,
      ...media,
    };
  }
  return null;
}

/** Quem estreou: a primeira audição da vida caiu dentro da janela. */
async function debutEvidence(data: PeriodData, reading: ProfileNarrative, timeZone: string): Promise<Evidence | null> {
  if (data.period === "all") return null;
  const text = textOf(reading);
  // na ordem em que a leitura fala deles: o assunto da manchete, não quem tocou mais
  const cited = byCitation((await data.artists()).filter((artist) => artist.plays >= 2 && mentions(text, artist.name)), reading.headline, text);
  for (const artist of cited) {
    const first = await prisma.listeningEvent.findFirst({
      where: { userId: data.userId, rawArtistName: artist.name },
      orderBy: { playedAt: "asc" },
      select: { id: true, playedAt: true, rawTrackName: true },
    });
    // quem chegou pelo disco do dia não é estreia
    if (!first || first.playedAt < data.start || data.doDia.some((play) => play.id === first.id)) continue;

    const total = await data.total();
    if (!claimsAgree(claimedCounts(text), [artist.plays, total])) return null;
    if (!claimsAgree(claimedShares(text), [percent(artist.plays, total)])) return null;
    const media = await mediaFor(data, artist.name, null);
    return {
      kind: "debut",
      lastAt: first.playedAt.toISOString(),
      artist: artist.name,
      plays: artist.plays,
      firstAt: formatWhen(first.playedAt, timeZone),
      firstTrack: first.rawTrackName,
      ...media,
    };
  }
  return null;
}

/** A sessão de madrugada: as audições seguidas entre 0h e 5h, com a hora de cada uma. */
async function nightEvidence(data: PeriodData, reading: ProfileNarrative, timeZone: string): Promise<Evidence | null> {
  if (!DAILY.includes(data.period)) return null;
  const events = await data.orderedEvents();
  const session = findLateNight(events, timeZone);
  if (!session || cortada(events[session.start].playedAt, events[session.start + session.plays - 1].playedAt, data.doDia)) return null;
  const text = textOf(reading);
  if (!claimsAgree(claimedCounts(text), [session.plays, events.length])) return null;
  // porcentagem não se prova com uma lista de horas
  if (claimedShares(text).length > 0) return null;

  const run = events.slice(session.start, session.start + session.plays);
  // a capa é de quem a frase cita; se ela não cita ninguém da sessão, de quem abriu a noite
  const lead = run.find((event) => mentions(text, event.track) || mentions(text, event.artist)) ?? run[0];
  const media = await mediaFor(data, lead.artist, lead.track);
  return {
    kind: "night",
    lastAt: run[run.length - 1].playedAt.toISOString(),
    from: session.from,
    to: session.to,
    plays: session.plays,
    steps: run.slice(0, NIGHT_STEPS).map((event) => ({ artist: event.artist, track: event.track, when: formatWhen(event.playedAt, timeZone) })),
    cover: media.cover,
    previewUrl: media.previewUrl,
    previewTrack: media.previewTrack,
    previewArtist: lead.artist,
  };
}

/** O dia de um artista só: quantas das audições daquele dia foram dele, e com quais faixas. */
async function bingeEvidence(data: PeriodData, reading: ProfileNarrative, timeZone: string): Promise<Evidence | null> {
  if (!DAILY.includes(data.period)) return null;
  const events = await data.orderedEvents();
  const binge = findBinge(events, timeZone);
  const text = textOf(reading);
  if (!binge || !mentions(text, binge.artist)) return null;

  const artistPlays = events.filter((event) => event.artist === binge.artist).length;
  if (!claimsAgree(claimedCounts(text), [binge.plays, binge.dayTotal, artistPlays, events.length])) return null;
  if (!claimsAgree(claimedShares(text), [percent(binge.plays, binge.dayTotal), percent(artistPlays, events.length)])) return null;

  const ofTheDay = events.filter((event) => event.artist === binge.artist && localClock(event.playedAt, timeZone).day === binge.day);
  const counts = new Map<string, number>();
  for (const event of ofTheDay) counts.set(event.track, (counts.get(event.track) ?? 0) + 1);
  const tracks = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([track, plays]) => ({ track, plays }));
  const media = await mediaFor(data, binge.artist, tracks[0]?.track ?? null);
  return {
    kind: "binge",
    lastAt: ofTheDay[ofTheDay.length - 1].playedAt.toISOString(),
    artist: binge.artist,
    plays: binge.plays,
    dayTotal: binge.dayTotal,
    day: formatWhen(ofTheDay[0].playedAt, timeZone).split(" · ")[0],
    tracks,
    ...media,
  };
}

/** O ponto fora da curva: um artista cujo gênero não conversa com nenhum dos que dominam a janela. */
async function outlierEvidence(data: PeriodData, reading: ProfileNarrative): Promise<Evidence | null> {
  const artists = await data.artists();
  const loaded = await loadArtistGenres(artists.map((artist) => artist.name));
  // "ROCK" e "rock" são o mesmo gênero, e a conta é a mesma dos fatos que ele recebe
  const genresOf = (name: string) => [...new Set((loaded.get(name) ?? []).map((tag) => tag.trim().toLowerCase()).filter(Boolean))];
  const weight = new Map<string, number>();
  for (const artist of artists) {
    const own = genresOf(artist.name);
    for (const genre of own) weight.set(genre, (weight.get(genre) ?? 0) + artist.plays / own.length);
  }
  const ranked = [...weight.entries()].sort((a, b) => b[1] - a[1]);
  const dominant = ranked.slice(0, DOMINANT_GENRES);
  const outliers = findOutliers(
    artists.map((artist) => ({ ...artist, genres: genresOf(artist.name) })),
    dominant.map(([genre]) => genre),
    { exclude: new Set(artists.slice(0, TOP_ARTISTS).map((artist) => artist.name)), limit: 50 },
  );
  const text = textOf(reading);
  const chosen = outliers.find((artist) => mentions(text, artist.name));
  if (!chosen) return null;

  const total = await data.total();
  const allWeight = ranked.reduce((sum, [, value]) => sum + value, 0) || 1;
  const shares = dominant.map(([genre, value]) => ({ genre: formatGenre(genre), share: percent(value, allWeight) }));
  if (!claimsAgree(claimedCounts(text), [chosen.plays, total])) return null;
  if (!claimsAgree(claimedShares(text), [percent(chosen.plays, total), ...shares.map((entry) => entry.share)])) return null;
  const media = await mediaFor(data, chosen.name, null);
  return { kind: "outlier", artist: chosen.name, genre: formatGenre(chosen.genre), plays: chosen.plays, dominant: shares, ...media };
}

async function transitionEvidence(data: PeriodData, reading: ProfileNarrative, timeZone: string): Promise<Evidence | null> {
  const events = await data.sequence();
  const at = pickTransition(events, textOf(reading));
  if (at < 0) return null;
  // porcentagem não se prova com um salto entre duas faixas
  if (claimedShares(textOf(reading)).length > 0) return null;
  const pair = [events[at], events[at + 1]];

  const genres = await loadArtistGenres(pair.map((event) => event.artist));
  const [from, to] = await Promise.all(
    pair.map(async (event): Promise<TransitionSide> => {
      const [cover, preview] = await Promise.all([
        coverOf(event.albumId, event.artist, event.track),
        previewFor(event.trackId, event.artist, event.track),
      ]);
      const genre = genres.get(event.artist)?.[0];
      return {
        artist: event.artist,
        track: event.track,
        genre: genre ? formatGenre(genre) : null,
        cover: { url: cover.url ?? preview.artworkUrl, title: cover.title ?? event.track, artist: event.artist },
        previewUrl: preview.url,
        when: formatWhen(event.playedAt, timeZone),
      };
    }),
  );

  const step = (event: (typeof events)[number]): ListeningStep => ({
    artist: event.artist,
    track: event.track,
    when: formatWhen(event.playedAt, timeZone),
  });
  return {
    kind: "transition",
    lastAt: events[Math.min(at + 3, events.length - 1)].playedAt.toISOString(),
    from,
    to,
    // pelo minuto do relógio, como a tela mostra: de 22:38 para 22:43 são 5 min, não 4 e meio arredondados
    gapMinutes: Math.max(0, minuteOf(pair[1].playedAt) - minuteOf(pair[0].playedAt)),
    context: { before: events.slice(Math.max(0, at - 2), at).filter((event) => event.artist).map(step), after: events.slice(at + 2, at + 4).filter((event) => event.artist).map(step) },
  };
}

async function rankingEvidence(data: PeriodData, reading: ProfileNarrative): Promise<Evidence | null> {
  const cited = reading.referencedEvidence ?? [];
  const units: Array<"album" | "track" | "artist"> = [];
  if (cited.includes("mostPlayed")) units.push("album", "track");
  if (cited.some((key) => key === "topArtists" || key === "risingArtists" || key === "topTracks")) units.push("artist");
  if (units.length === 0) return null;

  const lists = await Promise.all(units.map(async (unit) => ({ unit, rows: await data.top(unit) })));
  const labeled = lists.map(({ unit, rows }) => ({ unit, labels: rows.map((row) => row.label) }));
  // "o disco mais rodado" procura primeiro entre os discos, mesmo que a manchete cite uma faixa dele
  const ranked = rankedUnit(textOf(reading));
  const focus =
    (ranked ? focusIn(fieldsOf(reading), labeled.filter((list) => list.unit === ranked)) : null) ??
    focusIn(fieldsOf(reading), labeled);
  if (!focus) return null;
  const rows = lists.find((list) => list.unit === focus.unit)!.rows;
  const chosen = rows[focus.index];
  // duas audições não "dominam" nada: abaixo de três, a lista não prova o que a frase diz
  if (chosen.plays < MIN_RANKING_PLAYS) return null;
  const artist = focus.unit === "artist" ? chosen.label : chosen.sub;

  // todo "N vezes" e todo "N%" da frase precisam bater com algum número de verdade
  const text = textOf(reading);
  const [artistPlays, total] = await Promise.all([data.artistPlays(artist), data.total()]);
  if (!claimsAgree(claimedCounts(text), [chosen.plays, artistPlays, total])) return null;
  const shares = claimedShares(text);
  if (!claimsAgree(shares, [percent(chosen.plays, total), percent(artistPlays, total)])) return null;

  const scope = {
    ...data.where,
    rawArtistName: artist,
    ...(focus.unit === "album" ? { rawAlbumName: chosen.label } : focus.unit === "track" ? { rawTrackName: chosen.label } : {}),
  };
  // a capa: o disco citado, o disco da faixa citada, ou o disco que mais tocou do artista
  const [albumRow] = await prisma.listeningEvent.groupBy({
    by: ["albumId"],
    where: { ...scope, NOT: { albumId: null } },
    _count: { id: true },
    orderBy: { _count: { id: "desc" } },
    take: 1,
  });
  // a prévia: a faixa citada, ou a que mais tocou do disco ou do artista
  const previewTrack =
    focus.unit === "track"
      ? chosen.label
      : (
          await prisma.listeningEvent.groupBy({
            by: ["rawTrackName"],
            where: scope,
            _count: { id: true },
            orderBy: { _count: { id: "desc" } },
            take: 1,
          })
        )[0]?.rawTrackName ?? null;
  const trackEvent = previewTrack
    ? await prisma.listeningEvent.findFirst({
        where: { userId: data.userId, rawArtistName: artist, rawTrackName: previewTrack, NOT: { trackId: null } },
        orderBy: { playedAt: "desc" },
        select: { trackId: true },
      })
    : null;

  const [cover, preview] = await Promise.all([
    coverOf(albumRow?.albumId ?? null, artist, previewTrack),
    previewTrack ? previewFor(trackEvent?.trackId ?? null, artist, previewTrack) : Promise.resolve({ url: null, artworkUrl: null }),
  ]);

  const coverView: ConversationCover = {
    url: cover.url ?? preview.artworkUrl,
    title: cover.title ?? (focus.unit === "album" ? chosen.label : artist),
    artist,
  };
  return {
    kind: "ranking",
    unit: focus.unit,
    rows,
    focusIndex: focus.index,
    share: percent(chosen.plays, total),
    citesShare: shares.length > 0,
    cover: coverView,
    previewUrl: preview.url,
    previewTrack,
  };
}

async function decadesEvidence(data: PeriodData, reading: ProfileNarrative): Promise<Evidence | null> {
  if (!(reading.referencedEvidence ?? []).includes("eras")) return null;
  const events = await prisma.listeningEvent.findMany({
    where: data.where,
    select: { album: { select: { releaseYear: true } } },
  });
  const distribution = decadeDistribution(events.map((event) => event.album?.releaseYear));
  if (distribution.coverage < MIN_DECADE_COVERAGE || distribution.items.length === 0) return null;

  const available = new Set(distribution.items.map((item) => item.decade));
  // só as que a frase diz que pesam: a citada de passagem ("o restinho dos anos 70") não soma
  let focus = weightyDecades(decadesIn(textOf(reading)).filter((decade) => available.has(decade)), distribution.items);
  if (focus.length === 0) {
    // a frase fala de época sem nomear a década: as que somam a maior parte
    const sorted = [...distribution.items].sort((a, b) => b.share - a.share);
    let sum = 0;
    focus = [];
    for (const item of sorted) {
      if (sum >= 60 || focus.length >= 2) break;
      focus.push(item.decade);
      sum += item.share;
    }
    focus.sort((a, b) => a - b);
  }
  const focusShare = Number(
    distribution.items
      .filter((item) => focus.includes(item.decade))
      .reduce((sum, item) => sum + item.share, 0)
      .toFixed(1),
  );
  const truths = [focusShare, distribution.coverage, ...distribution.items.map((item) => item.share)];
  if (!claimsAgree(claimedShares(textOf(reading)), truths)) return null;
  return {
    kind: "decades",
    bars: distribution.items.map((item) => ({ decade: item.decade, share: item.share, plays: item.plays })),
    focus,
    focusShare,
    coverage: distribution.coverage,
  };
}

/** Audições por mês ("2023-06" → 728), para saber se a pessoa estava ouvindo algo num intervalo. */
async function monthlyPlays(userId: string): Promise<Map<string, number>> {
  const rows = await prisma.$queryRaw<Array<{ month: string; plays: number }>>`
    select to_char(date_trunc('month', "playedAt"), 'YYYY-MM') as month, count(*)::int as plays
    from "ListeningEvent" where "userId" = ${userId} group by 1`;
  return new Map(rows.map((row) => [row.month, row.plays]));
}

/**
 * Leitura que fala de volta só passa se toda volta que ela cita for de
 * verdade: o artista tocou antes do período e a pessoa estava ouvindo
 * música no meio-tempo.
 */
async function comebacksHold(
  data: PeriodData,
  reading: ProfileNarrative,
  monthly: () => Promise<Map<string, number>>,
): Promise<boolean> {
  if (!(reading.referencedEvidence ?? []).includes("comebacks")) return true;
  const text = textOf(reading);
  // todos os artistas da janela: quem volta raramente está entre os dez primeiros
  const artists = (await data.artists()).map((row) => row.name).filter((artist) => mentions(text, artist));
  if (artists.length === 0) return false;
  for (const artist of artists) {
    const last = await prisma.listeningEvent.findFirst({
      where: { userId: data.userId, rawArtistName: artist, playedAt: { lt: data.start } },
      orderBy: { playedAt: "desc" },
      select: { playedAt: true },
    });
    // nunca tinha tocado: não há volta nenhuma para contar
    if (!last) return false;
    if (!observedGap(await monthly(), last.playedAt, data.start)) return false;
  }
  return true;
}

/** Que tipo de prova cada sinal citado pela leitura pede. */
const KIND_OF_SIGNAL: Record<string, EvidenceKind> = {
  transition: "transition",
  eras: "decades",
  mostPlayed: "ranking",
  topArtists: "ranking",
  risingArtists: "ranking",
  topTracks: "ranking",
  loop: "loop",
  comebacks: "comeback",
  outliers: "outlier",
  debuts: "debut",
  lateNight: "night",
  binge: "binge",
};

/** O ângulo que a leitura recebeu no sorteio diz de que ela trata: a prova dele vem primeiro. */
const KIND_OF_ANGLE: Record<string, EvidenceKind> = {
  loop: "loop",
  volta: "comeback",
  surpresa: "outlier",
  estreia: "debut",
  madrugada: "night",
  maratona: "binge",
  transicao: "transition",
  epoca: "decades",
  "mais-ouvido": "ranking",
  mudanca: "ranking",
  numeros: "ranking",
};

async function evidenceFor(
  data: PeriodData,
  reading: ProfileNarrative,
  timeZone: string,
  monthly: () => Promise<Map<string, number>>,
): Promise<Candidate | null> {
  // a volta não é prova de leitura da IA: ela já nasce com a dela
  const resolvers: Record<EvidenceKind, () => Promise<Evidence | null>> = {
    volta: async () => null,
    transition: () => transitionEvidence(data, reading, timeZone),
    ranking: () => rankingEvidence(data, reading),
    decades: () => decadesEvidence(data, reading),
    loop: () => loopEvidence(data, reading, timeZone),
    comeback: () => comebackEvidence(data, reading, timeZone, monthly),
    outlier: () => outlierEvidence(data, reading),
    debut: () => debutEvidence(data, reading, timeZone),
    night: () => nightEvidence(data, reading, timeZone),
    binge: () => bingeEvidence(data, reading, timeZone),
  };
  // a prova segue o ângulo da leitura e, depois, o que ela cita, na ordem em
  // que cita: uma leitura de época que também cita o topo é sobre a época
  const text = textOf(reading);
  const kinds = [
    ...new Set(
      [
        // quem conta artistas novos é mostrado pela prova de estreia, se ela existir
        countsNewArtists(text) ? ("debut" as const) : undefined,
        KIND_OF_ANGLE[reading.angle ?? ""],
        ...(reading.referencedEvidence ?? []).map((signal) => KIND_OF_SIGNAL[signal]),
      ].filter((kind): kind is EvidenceKind => Boolean(kind)),
    ),
  ];
  const attempts = kinds.map((kind) => [kind, resolvers[kind]] as const);

  // a prova da unidade da frase vem primeiro; sem ela, fica a primeira que passou nos números
  let fallback: Candidate | null = null;
  for (const [kind, attempt] of attempts) {
    const evidence = await attempt();
    if (!evidence) continue;
    const candidate: Candidate = { period: data.period, kind, reading, evidence };
    if (unitsAgree(text, evidence)) return candidate;
    fallback ??= candidate;
  }
  return fallback;
}

export class ConversationService {
  constructor(private ai = new AIAnalysisService()) {}

  /**
   * A conversa pronta para a tela e, se houver, a janela cuja leitura
   * precisa ser escrita ou renovada — quem chama agenda isso depois da
   * resposta, uma janela por visita, para não gastar a cota de uma vez.
   */
  async load(userId: string, scope: ConversationScope = "recent"): Promise<{ view: ConversationView; refresh: PeriodKey | null }> {
    const [user, first, packs] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } }),
      prisma.listeningEvent.findFirst({
        where: { userId },
        orderBy: { playedAt: "asc" },
        select: { playedAt: true },
      }),
      Promise.all(PERIODS[scope].map(async (period) => ({ period, pack: await this.ai.peekPack(userId, period) }))),
    ]);
    const timeZone = user?.timezone ?? "America/Sao_Paulo";
    if (!first) return { view: { moments: [], writing: false, hasHistory: false }, refresh: null };

    const refresh = packs.find(({ pack }) => !pack || pack.stale)?.period ?? null;
    const stamp = packs.map(({ pack }) => pack?.view.builtAt ?? "-").join("|");
    const cacheKey = `${userId}:${scope}:${stamp}`;
    const cached = cache.get(cacheKey);
    const agora = new Date();
    if (cached && Date.now() - cached.at < CACHE_MS) return { view: cached.value, refresh };

    let monthlyCache: Promise<Map<string, number>> | null = null;
    const monthly = () => (monthlyCache ??= monthlyPlays(userId));

    const lidos = packs.flatMap(({ period, pack }) => (pack?.view.source === "ai" ? [{ period, readings: pack.view.readings, asOf: pack.view.builtAt ? new Date(pack.view.builtAt) : agora }] : []));
    // o disco do dia de toda a janela das leituras sai de uma vez; em "tudo", desde o começo
    const desde = lidos.map(({ period, asOf }) => (period === "all" ? new Date(0) : getPeriodRanges(period, asOf).current.start)).sort((a, b) => a.getTime() - b.getTime())[0];
    const [doDia, volta] = await Promise.all([
      desde ? audicoesDoDia(userId, desde, agora) : [],
      // só na conversa do dia: a volta é da semana. Sem ela, a conversa segue
      scope === "recent" ? voltaDaSemana(userId, agora).catch(() => null) : null,
    ]);

    // cada leitura procura a prova dela sem esperar as outras; a ordem continua a dos pacotes, que é a que decide quem entra
    const candidates = (await Promise.all(lidos.flatMap(({ period, readings, asOf }) => {
      const data = new PeriodData(userId, period, asOf, doDia);
      return readings.map(async (reading) => ((await comebacksHold(data, reading, monthly)) ? evidenceFor(data, reading, timeZone, monthly) : null));
    }))).filter((candidate): candidate is Candidate => candidate !== null);

    // uma forma e um artista por conversa: cada janela escreveu o seu pacote sem saber das outras
    const daVolta = volta ? momentoDaVolta(volta, windowLabel("7d", null), volta.trackId ? previewPath(volta.trackId) : null) : null;
    const pool = candidates.map((candidate) => ({ ...candidate, form: candidate.reading.form, subjects: subjectsOf(candidate.evidence) }))
      // a volta já fala desse artista
      .filter(({ subjects }) => !volta || !subjects.some((name) => normalize(name) === normalize(volta.artist)));
    const escritos: ConversationMoment[] = selectMoments(pool, { perPeriod: PER_PERIOD }).map(({ period, reading, evidence }) => ({
      key: `${period}:${reading.headline}`,
      period,
      window: windowLabel(period, first.playedAt, timeZone),
      headline: reading.headline,
      narrative: reading.narrative,
      insight: reading.insight,
      closing: reading.playfulClosing ?? null,
      evidence,
    }));

    const moments = daVolta ? [daVolta, ...escritos] : escritos;

    const view: ConversationView = {
      moments,
      // nenhuma leitura pronta ainda, e uma sendo pedida agora
      writing: moments.length === 0 && packs.every(({ pack }) => !pack),
      hasHistory: true,
    };
    cache.set(cacheKey, { at: Date.now(), value: view });
    for (const [key, entry] of cache) if (Date.now() - entry.at >= CACHE_MS) cache.delete(key);
    while (cache.size > 64) cache.delete(cache.keys().next().value!);
    return { view, refresh };
  }
}
