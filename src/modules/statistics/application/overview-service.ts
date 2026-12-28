import { prisma } from "@/lib/db/prisma";
import { audicoesDoDia, doDiaPorArtista } from "@/modules/classics/application/escuta";
import { previewPath } from "@/lib/music/preview-path";
import { loadArtistGenres } from "./artist-genres";
import { decadeDistribution, type DecadeDistribution } from "./decades";

/** "1d" são as últimas 24 horas: a janela da conversa que muda de um dia para o outro. */
export type PeriodKey = "1d" | "7d" | "30d" | "1y" | "all";
export interface PeriodRange { start: Date; end: Date }

/**
 * Discos do rack do período. Vale para a tela e para o perfil que vai à IA:
 * os dois precisam enxergar a mesma prateleira, senão sobra capa sem
 * comentário escrito para ela.
 *
 * Cada disco custa dois comentários na resposta do modelo, então este
 * número é o que decide o tamanho do pacote — não a frequência das
 * chamadas, que é da cadência.
 */
export const RACK_SIZE = 12;

export function getPeriodRanges(period: PeriodKey, referenceDate = new Date()): { current: PeriodRange; previous: PeriodRange | null } {
  const end = new Date(referenceDate);
  if (period === "all") return { current: { start: new Date(0), end }, previous: null };
  const days = period === "1d" ? 1 : period === "7d" ? 7 : period === "1y" ? 365 : 30;
  const start = new Date(end.getTime() - days * 86_400_000);
  return { current: { start, end }, previous: { start: new Date(start.getTime() - days * 86_400_000), end: start } };
}

export function percentChange(current: number, previous: number): number | null {
  return previous === 0 ? null : Math.round(((current - previous) / previous) * 100);
}

interface MetricSummary {
  totalPlays: number; uniqueArtists: number; uniqueTracks: number; listeningMinutes: number;
  durationSource: "TRACK_METADATA" | "ESTIMATE";
  /** Quanto das audições do período tem duração real (do catálogo), em %. O resto é estimado. */
  durationCoverage: number;
  playsChangePercent: number | null;
  artistsChangePercent: number | null; tracksChangePercent: number | null;
}
interface ConcentrationMetrics { top5ArtistShare: number; top10TrackShare: number; artistDiversityRatio: number }
interface TopArtistItem { id: string | null; name: string; plays: number; share: number; country?: string | null; tags?: string[] }
interface TopTrackItem { id: string | null; name: string; artistName: string; plays: number }
export interface AlbumItem {
  id: string | null; title: string; artistName: string; plays: number; coverUrl?: string;
  /** Prévia da faixa mais ouvida do disco que tem prévia no catálogo. */
  previewUrl?: string;
  previewTrack?: string;
  appleMusicUrl?: string;
}
export interface ActivityPoint { label: string; hours: number; plays: number }
/** Fatias em % da escuta com gênero conhecido; `delta` é a diferença, em pontos. */
export interface TasteShiftItem { genre: string; delta: number; currentShare: number; previousShare: number }
interface DiscoveryItem { id: string; artistName: string; albumName: string; discoveredAt: string; plays: number; coverUrl?: string }
interface RecommendationItem { id: string; title: string; artistName: string; coverUrl?: string; reason: string }
interface AiStorySummary { headline: string; narrative: string; insight: string }
interface DataQuality {
  linkedEvents: number; linkedEventsPercentage: number; enrichedArtists: number; totalArtists: number;
  artistMetadataPercentage: number; coveredAlbums: number; totalAlbums: number; albumCoverPercentage: number;
}

/** Abaixo disso a mudança de fatia é ruído de gênero pequeno, não gosto mudando. */
const MIN_SHIFT_POINTS = 0.3;

/**
 * O que mudou no gosto: quanto da escuta cada gênero ocupava antes e agora,
 * e a diferença em pontos. É a fatia que conta, não a contagem: ouvir mais
 * no total não faz todo gênero "subir", e um gênero que foi de 0,1% para 1%
 * cresceu 900% sem mudar nada no que você ouve.
 */
export function calculateTasteShift(
  currentArtists: Array<{ name: string; plays: number; tags: string[] }>,
  previousArtists: Array<{ name: string; plays: number; tags: string[] }>,
): { rising: TasteShiftItem[]; declining: TasteShiftItem[] } {
  const aggregate = (artists: typeof currentArtists) => {
    const totals = new Map<string, number>();
    for (const artist of artists) {
      if (!artist.tags.length) continue;
      const contribution = artist.plays / artist.tags.length;
      for (const rawTag of artist.tags) {
        const tag = rawTag.trim().toLowerCase();
        if (tag) totals.set(tag, (totals.get(tag) ?? 0) + contribution);
      }
    }
    return totals;
  };
  const current = aggregate(currentArtists);
  const previous = aggregate(previousArtists);
  const currentTotal = [...current.values()].reduce((sum, value) => sum + value, 0);
  const previousTotal = [...previous.values()].reduce((sum, value) => sum + value, 0);
  // sem gênero conhecido num dos lados não há o que comparar
  if (currentTotal === 0 || previousTotal === 0) return { rising: [], declining: [] };

  const shifts: TasteShiftItem[] = [];
  for (const genre of new Set([...current.keys(), ...previous.keys()])) {
    const currentShare = ((current.get(genre) ?? 0) / currentTotal) * 100;
    const previousShare = ((previous.get(genre) ?? 0) / previousTotal) * 100;
    const delta = currentShare - previousShare;
    if (Math.abs(delta) < MIN_SHIFT_POINTS) continue;
    shifts.push({
      genre,
      delta: Number(delta.toFixed(1)),
      currentShare: Number(currentShare.toFixed(1)),
      previousShare: Number(previousShare.toFixed(1)),
    });
  }
  return {
    rising: shifts.filter((item) => item.delta > 0).sort((a, b) => b.delta - a.delta).slice(0, 5),
    declining: shifts.filter((item) => item.delta < 0).sort((a, b) => a.delta - b.delta).slice(0, 5),
  };
}
export interface OverviewData {
  period: PeriodKey; summary: MetricSummary; concentration: ConcentrationMetrics;
  topArtists: TopArtistItem[]; topTracks: TopTrackItem[]; topAlbums: AlbumItem[];
  listeningActivity: ActivityPoint[]; tasteShift: { rising: TasteShiftItem[]; declining: TasteShiftItem[] };
  /** De que décadas vêm os discos que tocaram no período. */
  decades: DecadeDistribution;
  discoveries: DiscoveryItem[]; recommended: RecommendationItem | null; aiStory: AiStorySummary;
  syncStatus: { lastSyncedAt: Date | null; totalStoredEvents: number };
  dataQuality: DataQuality;
}

export function createEmptyOverview(period: PeriodKey, lastSyncedAt: Date | null = null, totalStoredEvents = 0): OverviewData {
  return {
    period,
    summary: { totalPlays: 0, uniqueArtists: 0, uniqueTracks: 0, listeningMinutes: 0, durationSource: "ESTIMATE", durationCoverage: 0, playsChangePercent: null, artistsChangePercent: null, tracksChangePercent: null },
    concentration: { top5ArtistShare: 0, top10TrackShare: 0, artistDiversityRatio: 0 },
    topArtists: [], topTracks: [], topAlbums: [], listeningActivity: [],
    tasteShift: { rising: [], declining: [] }, decades: { items: [], coverage: 0 }, discoveries: [], recommended: null,
    aiStory: {
      headline: "Seu histórico musical começa aqui.",
      narrative: "Sincronize suas audições do Last.fm para gerar estatísticas verificáveis.",
      insight: "Nenhuma conclusão foi gerada sem dados suficientes.",
    },
    syncStatus: { lastSyncedAt, totalStoredEvents },
    dataQuality: { linkedEvents: 0, linkedEventsPercentage: 0, enrichedArtists: 0, totalArtists: 0, artistMetadataPercentage: 0, coveredAlbums: 0, totalAlbums: 0, albumCoverPercentage: 0 },
  };
}

export function activityByUtcDay(events: { playedAt: Date }[]): ActivityPoint[] {
  const days = new Map<string, number>();
  for (const event of events) {
    const day = event.playedAt.toISOString().slice(0, 10);
    days.set(day, (days.get(day) ?? 0) + 1);
  }
  return [...days.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([label, plays]) => ({
    label, plays, hours: Number(((plays * 3.5) / 60).toFixed(1)),
  }));
}

/** Duração assumida para uma faixa sem duração conhecida: 3min30. */
const ESTIMATED_TRACK_MS = 210_000;

/** Os artistas da janela menos as audições do disco do dia; quem só tinha elas sai. */
const semODiaPorArtista = (groups: Array<{ rawArtistName: string; _count: { id: number } }>, doDia: Map<string, number>) =>
  groups.map((item) => ({ ...item, _count: { id: item._count.id - (doDia.get(item.rawArtistName) ?? 0) } })).filter((item) => item._count.id > 0);

export class OverviewService {
  async getOverviewData(userId: string, period: PeriodKey = "30d", referenceDate = new Date()): Promise<OverviewData> {
    const { current, previous } = getPeriodRanges(period, referenceDate);
    const [connection, totalStoredEvents, linkedEvents, totalArtists, enrichedArtists, totalAlbums, coveredAlbums] = await Promise.all([
      // a fonte que trouxe a última música: Last.fm até 1º/dez/2026, ListenBrainz depois
      prisma.providerConnection.findFirst({ where: { userId, provider: { in: ["lastfm", "listenbrainz"] } }, orderBy: { lastSyncedAt: { sort: "desc", nulls: "last" } } }),
      prisma.listeningEvent.count({ where: { userId, playedAt: { lte: current.end } } }),
      prisma.listeningEvent.count({ where: { userId, artistId: { not: null } } }),
      prisma.artist.count(),
      prisma.artist.count({ where: { metadataStatus: "RESOLVED" } }),
      prisma.album.count(),
      prisma.album.count({ where: { coverUrl: { not: null } } }),
    ]);
    const empty = createEmptyOverview(period, connection?.lastSyncedAt ?? null, totalStoredEvents);
    empty.dataQuality = {
      linkedEvents, linkedEventsPercentage: totalStoredEvents ? Math.round((linkedEvents / totalStoredEvents) * 100) : 0,
      enrichedArtists, totalArtists, artistMetadataPercentage: totalArtists ? Math.round((enrichedArtists / totalArtists) * 100) : 0,
      coveredAlbums, totalAlbums, albumCoverPercentage: totalAlbums ? Math.round((coveredAlbums / totalAlbums) * 100) : 0,
    };
    if (totalStoredEvents === 0) return empty;

    const currentWhere = period === "all" ? { userId, playedAt: { lte: current.end } } : { userId, playedAt: { gte: current.start, lte: current.end } };
    const currentPlays = await prisma.listeningEvent.count({ where: currentWhere });
    if (currentPlays === 0) return empty;

    const [artistGroups, trackGroups, albumGroups, periodEvents] = await Promise.all([
      prisma.listeningEvent.groupBy({ by: ["rawArtistName"], where: currentWhere, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
      prisma.listeningEvent.groupBy({ by: ["rawArtistName", "rawTrackName"], where: currentWhere, _count: { id: true }, orderBy: { _count: { id: "desc" } } }),
      prisma.listeningEvent.groupBy({ by: ["rawArtistName", "rawAlbumName"], where: { ...currentWhere, NOT: { rawAlbumName: null } }, _count: { id: true }, orderBy: { _count: { id: "desc" } }, take: RACK_SIZE }),
      prisma.listeningEvent.findMany({
        where: currentWhere,
        select: { playedAt: true, track: { select: { durationMs: true } }, album: { select: { releaseYear: true } } },
        orderBy: { playedAt: "asc" },
      }),
    ]);

    const [previousPlays, previousArtistGroups, previousTrackGroups] = previous ? await Promise.all([
      prisma.listeningEvent.count({ where: { userId, playedAt: { gte: previous.start, lt: previous.end } } }),
      prisma.listeningEvent.groupBy({
        by: ["rawArtistName"], where: { userId, playedAt: { gte: previous.start, lt: previous.end } },
        _count: { id: true }, orderBy: { _count: { id: "desc" } },
      }),
      prisma.listeningEvent.groupBy({ by: ["rawArtistName", "rawTrackName"], where: { userId, playedAt: { gte: previous.start, lt: previous.end } } }),
    ]) : [0, [], []];

    // gênero com a reserva do catálogo: o mesmo mapa serve ao ranking e à evolução
    const genresByArtist = await loadArtistGenres([
      ...artistGroups.map((item) => item.rawArtistName),
      ...previousArtistGroups.map((item) => item.rawArtistName),
    ]);

    const topArtistGroups = artistGroups.slice(0, 10);
    const artistMetadata = await prisma.artist.findMany({
      where: { name: { in: topArtistGroups.map((item) => item.rawArtistName) } },
      select: { id: true, name: true, country: true },
    });
    const metadataByName = new Map(artistMetadata.map((artist) => [artist.name, artist]));
    const topArtists: TopArtistItem[] = topArtistGroups.map((item) => {
      const metadata = metadataByName.get(item.rawArtistName);
      return {
        id: metadata?.id ?? null, name: item.rawArtistName, plays: item._count.id,
        share: Number((item._count.id / currentPlays).toFixed(3)), country: metadata?.country ?? null,
        tags: genresByArtist.get(item.rawArtistName) ?? [],
      };
    });
    const topTracks: TopTrackItem[] = trackGroups.slice(0, 10).map((item) => ({
      id: null, name: item.rawTrackName, artistName: item.rawArtistName, plays: item._count.id,
    }));

    const topAlbums = await this.loadTopAlbums(albumGroups, currentWhere);

    // "o que mudou" fala de gosto: o disco do dia do Clássico sai das duas janelas. Os outros números contam tudo que tocou
    const doDia = previous ? await audicoesDoDia(userId, previous.start, current.end) : [];
    const tasteShift = previous ? calculateTasteShift(
      semODiaPorArtista(artistGroups, doDiaPorArtista(doDia, current.start)).map((item) => ({ name: item.rawArtistName, plays: item._count.id, tags: genresByArtist.get(item.rawArtistName) ?? [] })),
      semODiaPorArtista(previousArtistGroups, doDiaPorArtista(doDia, previous.start, previous.end)).map((item) => ({ name: item.rawArtistName, plays: item._count.id, tags: genresByArtist.get(item.rawArtistName) ?? [] })),
    ) : { rising: [], declining: [] };
    const firstListens = await prisma.listeningEvent.groupBy({
      by: ["rawArtistName"], where: { userId, playedAt: { lte: current.end } }, _min: { playedAt: true }, _count: { id: true },
      orderBy: { _min: { playedAt: "desc" } }, take: 100,
    });
    const discoverySeeds = firstListens
      .filter((item) => item._min.playedAt && item._min.playedAt >= current.start && item._min.playedAt <= current.end)
      .slice(0, 6);
    const discoveryEvents = await Promise.all(discoverySeeds.map((item) => prisma.listeningEvent.findFirst({
      where: { userId, rawArtistName: item.rawArtistName }, orderBy: { playedAt: "asc" },
      select: { id: true, rawAlbumName: true, album: { select: { coverUrl: true } } },
    })));
    const discoveries: DiscoveryItem[] = discoverySeeds.map((item, index) => ({
      id: discoveryEvents[index]?.id ?? `discovery-${index}`, artistName: item.rawArtistName,
      albumName: discoveryEvents[index]?.rawAlbumName ?? "", discoveredAt: item._min.playedAt!.toISOString(),
      plays: item._count.id, coverUrl: discoveryEvents[index]?.album?.coverUrl ?? undefined,
    }));
    const latestRecommendation = await prisma.recommendationItem.findFirst({
      where: { session: { userId } }, orderBy: { createdAt: "desc" },
      select: { id: true, trackName: true, artistName: true, albumName: true, reason: true },
    });
    const recommendationAlbum = latestRecommendation?.albumName ? await prisma.album.findFirst({
      where: { name: latestRecommendation.albumName, artist: { name: latestRecommendation.artistName } },
      select: { coverUrl: true },
    }) : null;
    const mainArtist = topArtists[0];
    const knownDurationMs = periodEvents.reduce((sum, event) => sum + (event.track?.durationMs ?? 0), 0);
    const knownDurationEvents = periodEvents.filter((event) => event.track?.durationMs).length;
    const listeningMinutes = Math.round((knownDurationMs + (currentPlays - knownDurationEvents) * ESTIMATED_TRACK_MS) / 60_000);

    return {
      period,
      summary: {
        totalPlays: currentPlays, uniqueArtists: artistGroups.length, uniqueTracks: trackGroups.length,
        listeningMinutes, durationSource: knownDurationEvents === currentPlays ? "TRACK_METADATA" : "ESTIMATE",
        durationCoverage: Math.round((knownDurationEvents / currentPlays) * 100),
        playsChangePercent: previous ? percentChange(currentPlays, previousPlays) : null,
        artistsChangePercent: previous ? percentChange(artistGroups.length, previousArtistGroups.length) : null,
        tracksChangePercent: previous ? percentChange(trackGroups.length, previousTrackGroups.length) : null,
      },
      concentration: {
        top5ArtistShare: Math.round((topArtists.slice(0, 5).reduce((sum, item) => sum + item.plays, 0) / currentPlays) * 100),
        top10TrackShare: Math.round((topTracks.reduce((sum, item) => sum + item.plays, 0) / currentPlays) * 100),
        artistDiversityRatio: Math.min(100, Math.round((artistGroups.length / currentPlays) * 100)),
      },
      topArtists, topTracks, topAlbums, listeningActivity: activityByUtcDay(periodEvents),
      tasteShift,
      decades: decadeDistribution(periodEvents.map((event) => event.album?.releaseYear)),
      discoveries,
      recommended: latestRecommendation ? {
        id: latestRecommendation.id, title: latestRecommendation.trackName, artistName: latestRecommendation.artistName,
        reason: latestRecommendation.reason ?? "Motivo não registrado para este item.", coverUrl: recommendationAlbum?.coverUrl ?? undefined,
      } : null,
      aiStory: {
        headline: `${mainArtist.name} liderou este período.`,
        narrative: `Foram ${currentPlays} audições entre ${artistGroups.length} artistas e ${trackGroups.length} faixas distintas.`,
        insight: `${mainArtist.name} representou ${(mainArtist.share * 100).toFixed(1)}% das audições do período.`,
      },
      syncStatus: { lastSyncedAt: connection?.lastSyncedAt ?? null, totalStoredEvents },
      dataQuality: empty.dataQuality,
    };
  }

  /**
   * Os discos do período com capa, link do Apple Music e uma prévia: a
   * da faixa mais ouvida do disco que tem prévia no catálogo. É o que a
   * vitrola toca quando o disco está na agulha.
   */
  private async loadTopAlbums(
    albumGroups: Array<{ rawArtistName: string; rawAlbumName: string | null; _count: { id: number } }>,
    currentWhere: { userId: string; playedAt?: { gte?: Date; lte: Date } },
  ): Promise<AlbumItem[]> {
    const albumKeys = albumGroups.filter((item) => item.rawAlbumName);
    if (albumKeys.length === 0) return [];

    const canonicalAlbums = await prisma.album.findMany({
      where: { OR: albumKeys.map((item) => ({ name: item.rawAlbumName!, artist: { name: item.rawArtistName } })) },
      select: { id: true, name: true, coverUrl: true, appleMusicUrl: true, artist: { select: { name: true } } },
    });
    const canonicalByKey = new Map(canonicalAlbums.map((album) => [`${album.artist.name}\u0000${album.name}`, album]));

    const trackPlays = canonicalAlbums.length ? await prisma.listeningEvent.groupBy({
      by: ["albumId", "trackId"],
      where: { ...currentWhere, albumId: { in: canonicalAlbums.map((album) => album.id) }, track: { previewUrl: { not: null } } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    }) : [];

    // a lista vem do mais ouvido para o menos: a primeira faixa de cada disco vence
    const bestTrackByAlbum = new Map<string, string>();
    for (const row of trackPlays) {
      if (row.albumId && row.trackId && !bestTrackByAlbum.has(row.albumId)) bestTrackByAlbum.set(row.albumId, row.trackId);
    }
    const previewTracks = bestTrackByAlbum.size ? await prisma.track.findMany({
      where: { id: { in: [...bestTrackByAlbum.values()] } },
      select: { id: true, name: true, previewUrl: true },
    }) : [];
    const trackById = new Map(previewTracks.map((track) => [track.id, track]));

    return albumKeys.map((item) => {
      const canonical = canonicalByKey.get(`${item.rawArtistName}\u0000${item.rawAlbumName}`);
      const preview = canonical ? trackById.get(bestTrackByAlbum.get(canonical.id) ?? "") : undefined;
      return {
        id: canonical?.id ?? null, title: item.rawAlbumName!, artistName: item.rawArtistName,
        plays: item._count.id, coverUrl: canonical?.coverUrl ?? undefined,
        previewUrl: preview?.previewUrl ? previewPath(preview.id) : undefined,
        previewTrack: preview?.name,
        appleMusicUrl: canonical?.appleMusicUrl ?? undefined,
      };
    });
  }
}
