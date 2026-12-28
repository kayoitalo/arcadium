import { prisma } from "@/lib/db/prisma";
import { audicoesDoDia, doDiaPorArtista, semODia } from "@/modules/classics/application/escuta";
import { loadArtistGenres } from "@/modules/statistics/application/artist-genres";
import { decadeDistribution } from "@/modules/statistics/application/decades";
import { getPeriodRanges, RACK_SIZE, type PeriodKey } from "@/modules/statistics/application/overview-service";
import type { MusicProfileInput } from "../domain/ai-analysis.types";
import {
  findBinge,
  findComebacks,
  findDebuts,
  findLateNight,
  findOutliers,
  cortada,
  findUnlikelyTransition,
  longestLoop,
  topTrackByArtist,
} from "./listening-signals";

/** Abaixo disso o retrato das décadas é parcial demais para virar piada. */
const MIN_ERA_COVERAGE = 20;

/** Os gêneros que definem o "padrão" do período — a surpresa se mede contra eles. */
const DOMINANT_GENRES = 5;

/** Sumido há pelo menos isso, e com a pessoa ouvindo música nesse intervalo. */
const COMEBACK_GAP_DAYS = 90;
const MIN_PLAYS_BEFORE_COMEBACK = 30;

/** Madrugada e "um dia tomado por um artista" são assunto de dia e de semana; num mês viram ruído. */
const DAILY_SIGNALS: PeriodKey[] = ["1d", "7d"];

/** "8 nov": o dia de uma maratona, dito do jeito que se fala. */
function dayLabel(day: string): string {
  const parts = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", timeZone: "UTC" }).formatToParts(new Date(`${day}T12:00:00Z`));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((entry) => entry.type === type)?.value ?? "";
  return `${part("day")} ${part("month").replace(".", "")}`;
}

/**
 * O disco do dia do Clássico fica fora: quem escolheu foi o jornal, e contado
 * aqui ele virava gosto ("mais MPB" na semana em que saiu Clube da Esquina).
 * As voltas a ele contam. A prova da conversa mede do mesmo jeito.
 */
export class ProfileBuilder {

  async buildProfile(userId: string, period: PeriodKey = "30d"): Promise<MusicProfileInput> {
    const { current, previous } = getPeriodRanges(period);
    const doDia = await audicoesDoDia(userId, period === "all" ? undefined : previous?.start ?? current.start, current.end);
    const livre = semODia(doDia);

    /** Tudo que tocou na janela, com o disco do dia: só pra saber o que veio logo depois do quê. */
    const tudoWhere =
      period === "all"
        ? { userId }
        : { userId, playedAt: { gte: current.start, lte: current.end } };
    const currentWhere = { ...tudoWhere, ...livre };

    const totalPlays = await prisma.listeningEvent.count({ where: currentWhere });

    // todos os artistas do período com contagem: base do ranking, da surpresa e das voltas
    const artistPlays = await prisma.listeningEvent.groupBy({
      by: ["rawArtistName"],
      where: currentWhere,
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
    });
    const uniqueArtists = artistPlays.length;

    // com contagem: além de medir as faixas únicas, diz qual música de cada artista mais tocou
    const trackPlays = await prisma.listeningEvent.groupBy({
      by: ["rawArtistName", "rawTrackName"],
      where: currentWhere,
      _count: { id: true },
    });
    const uniqueTracks = trackPlays.length;
    const topTrackOf = topTrackByArtist(
      trackPlays
        .filter((row) => row.rawTrackName)
        .map((row) => ({ artist: row.rawArtistName, track: row.rawTrackName, plays: row._count?.id ?? 0 })),
    );

    const topArtistsGrouped = artistPlays.slice(0, 10);

    let previousArtistPlays = new Map<string, number>();
    let previousTotal = 0;
    if (previous && period !== "all") {
      const prevGrouped = await prisma.listeningEvent.groupBy({
        by: ["rawArtistName"],
        where: { userId, ...livre, playedAt: { gte: previous.start, lt: previous.end } },
        _count: { id: true },
      });
      for (const item of prevGrouped) {
        previousArtistPlays.set(item.rawArtistName, item._count.id);
      }
      previousTotal = await prisma.listeningEvent.count({
        where: { userId, ...livre, playedAt: { gte: previous.start, lt: previous.end } },
      });
    }

    const topArtists = topArtistsGrouped.map((item) => {
      const currentShare = totalPlays > 0 ? item._count.id / totalPlays : 0;
      const prevPlays = previousArtistPlays.get(item.rawArtistName) || 0;
      const prevShare = previousTotal > 0 ? prevPlays / previousTotal : 0;

      return {
        name: item.rawArtistName,
        plays: item._count.id,
        share: Number(currentShare.toFixed(3)),
        shareChange: previous ? Number((currentShare - prevShare).toFixed(3)) : null,
      };
    });

    const risingArtists = topArtists
      .filter((a) => a.shareChange !== null && a.shareChange > 0 && a.plays >= 3)
      .sort((a, b) => (b.shareChange || 0) - (a.shareChange || 0))
      .slice(0, 5)
      .map((a) => ({
        name: a.name,
        plays: a.plays,
        shareChange: a.shareChange || 0,
      }));

    // tags do MusicBrainz, com o gênero do catálogo da Apple de reserva — de
    // todos os artistas do período, porque a surpresa mora fora do topo
    const genresByArtist = await loadArtistGenres(artistPlays.map((item) => item.rawArtistName));

    // o mesmo peso que a prova da conversa usa: todos os artistas da janela, e
    // "ROCK" e "rock" são o mesmo gênero. Contando só o topo, ele chamava de
    // "gênero número um" um que a prova ao lado nem mostrava.
    const genrePlays = new Map<string, number>();
    for (const item of artistPlays) {
      const tags = [...new Set((genresByArtist.get(item.rawArtistName) ?? []).map((tag) => tag.trim().toLowerCase()).filter(Boolean))];
      const weight = tags.length ? item._count.id / tags.length : 0;
      for (const tag of tags) {
        genrePlays.set(tag, (genrePlays.get(tag) || 0) + weight);
      }
    }
    const totalGenreWeight = [...genrePlays.values()].reduce((a, b) => a + b, 0) || 1;
    const topGenres = [...genrePlays.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({
        name,
        share: Number((count / totalGenreWeight).toFixed(3)),
      }));

    let newArtists = 0;
    let newArtistPlays = 0;
    const firstEver = new Map<string, Date>();
    if (period !== "all") {
      const firstListens = await prisma.listeningEvent.groupBy({
        by: ["rawArtistName"], where: { userId }, _min: { playedAt: true }, _count: { id: true },
      });
      // quem chegou pelo disco do dia não é estreia: não foi a pessoa que foi atrás
      const escolhidos = new Set(artistPlays.map((item) => item.rawArtistName));
      const chegadas = new Set(doDia.map((play) => `${play.artist}|${play.at.getTime()}`));
      for (const firstListen of firstListens) {
        if (firstListen._min.playedAt && chegadas.has(`${firstListen.rawArtistName}|${firstListen._min.playedAt.getTime()}`)) continue;
        if (firstListen._min.playedAt) firstEver.set(firstListen.rawArtistName, firstListen._min.playedAt);
        if (escolhidos.has(firstListen.rawArtistName) && firstListen._min.playedAt && firstListen._min.playedAt >= current.start && firstListen._min.playedAt <= current.end) {
          newArtists++;
          const currentArtist = topArtistsGrouped.find((item) => item.rawArtistName === firstListen.rawArtistName);
          newArtistPlays += currentArtist?._count.id ?? 0;
        }
      }
    }

    const top5Plays = topArtists.slice(0, 5).reduce((acc, a) => acc + a.plays, 0);
    const topTracksGrouped = await prisma.listeningEvent.groupBy({
      by: ["rawTrackName"],
      where: currentWhere,
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 10,
    });
    const top10TrackPlays = topTracksGrouped.reduce((acc, t) => acc + t._count.id, 0);

    // o que mais tocou: base para as curiosidades sobre "o mais escutado"
    const [topTrack] = await prisma.listeningEvent.groupBy({
      by: ["rawArtistName", "rawTrackName"],
      where: currentWhere,
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: 1,
    });
    // os discos mais ouvidos: o primeiro é "o mais ouvido", todos são o rack
    // da Visão geral. Mesmo RACK_SIZE da tela, de propósito — a IA precisa
    // ter escrito sobre cada capa que a pessoa vê
    const albumRows = await prisma.listeningEvent.groupBy({
      by: ["rawArtistName", "rawAlbumName"],
      where: { ...currentWhere, NOT: { rawAlbumName: null } },
      _count: { id: true },
      orderBy: { _count: { id: "desc" } },
      take: RACK_SIZE,
    });
    const [topAlbum] = albumRows;
    // um dia não tem prateleira: pedir dois comentários por disco só engordaria a resposta
    const rackAlbums = (period === "1d" ? [] : albumRows)
      .filter((row) => row.rawAlbumName)
      .map((row) => ({ album: row.rawAlbumName as string, artist: row.rawArtistName as string, plays: row._count.id as number }));

    // em ordem cronológica: serve às décadas e à faixa que tocou em sequência
    const allEvents = await prisma.listeningEvent.findMany({
      where: tudoWhere,
      select: { id: true, rawArtistName: true, rawTrackName: true, playedAt: true, album: { select: { releaseYear: true } } },
      orderBy: { playedAt: "asc" },
    });

    const foraDaConta = new Set(doDia.map((play) => play.id));
    const periodEvents = allEvents.filter((event) => !foraDaConta.has(event.id));

    const decades = decadeDistribution(periodEvents.map((event) => event.album?.releaseYear));
    const eras = decades.coverage >= MIN_ERA_COVERAGE
      ? [...decades.items]
          .sort((a, b) => b.share - a.share)
          .slice(0, 5)
          .map((item) => ({ decade: `${item.decade}s`, share: Number((item.share / 100).toFixed(3)) }))
      : [];

    // onde tocou o disco do dia fica um vazio: sem ele, duas músicas que o disco separava pareceriam seguidas
    const orderedPlays = allEvents.map((event) => (foraDaConta.has(event.id) ? { artist: null, track: null } : { artist: event.rawArtistName, track: event.rawTrackName }));
    const loop = longestLoop(orderedPlays);
    const transition = findUnlikelyTransition(
      orderedPlays,
      genresByArtist,
      new Map(artistPlays.map((item) => [item.rawArtistName, item._count.id])),
    );

    // os sinais do dia a dia: quem estreou, a madrugada e o dia de um artista só
    const debuts = period === "all"
      ? []
      : findDebuts(
          artistPlays.map((item) => ({ name: item.rawArtistName, plays: item._count.id })),
          firstEver,
          current.start,
        );
    let lateNight: MusicProfileInput["lateNight"] = null;
    let binge: MusicProfileInput["binge"] = null;
    if (DAILY_SIGNALS.includes(period)) {
      const user = await prisma.user.findUnique({ where: { id: userId }, select: { timezone: true } });
      const timeZone = user?.timezone ?? "America/Sao_Paulo";
      const timed = periodEvents
        .filter((event) => event.rawArtistName && event.rawTrackName)
        .map((event) => ({ artist: event.rawArtistName, track: event.rawTrackName, playedAt: event.playedAt }));
      const session = findLateNight(timed, timeZone);
      // com o disco do dia no meio, "seguidas" seria mentira
      if (session && !cortada(timed[session.start].playedAt, timed[session.start + session.plays - 1].playedAt, doDia)) {
        lateNight = {
          plays: session.plays,
          from: session.from,
          to: session.to,
          tracks: timed.slice(session.start, session.start + 3).map(({ artist, track }) => ({ artist, track })),
        };
      }
      const day = findBinge(timed, timeZone);
      if (day) binge = { artist: day.artist, plays: day.plays, dayTotal: day.dayTotal, day: dayLabel(day.day) };
    }

    // o "padrão" do período vem de todos os artistas, pesados pelas audições —
    // medido só pelo topo, o gênero principal de quem ouve muitos artistas
    // pequenos (hip hop, por exemplo) viraria surpresa por engano
    const periodGenreWeight = new Map<string, number>();
    for (const item of artistPlays) {
      const genres = genresByArtist.get(item.rawArtistName) ?? [];
      for (const genre of genres) {
        periodGenreWeight.set(genre, (periodGenreWeight.get(genre) ?? 0) + item._count.id / genres.length);
      }
    }
    const dominantGenres = [...periodGenreWeight.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, DOMINANT_GENRES)
      .map(([genre]) => genre);

    const outliers = findOutliers(
      artistPlays.map((item) => ({
        name: item.rawArtistName,
        plays: item._count.id,
        genres: genresByArtist.get(item.rawArtistName) ?? [],
      })),
      dominantGenres,
      { exclude: new Set(topArtists.map((artist) => artist.name)) },
    );

    // quem voltou só faz sentido com um "antes" — no período "tudo" não há.
    // E só se a pessoa estava ouvindo música antes do período: com um buraco
    // no histórico, todo artista pareceria ter voltado de anos sumido
    let comebacks: MusicProfileInput["comebacks"] = [];
    const activeBefore = period !== "all" && await prisma.listeningEvent.count({
      where: {
        userId,
        playedAt: { gte: new Date(current.start.getTime() - COMEBACK_GAP_DAYS * 86_400_000), lt: current.start },
      },
    }) >= MIN_PLAYS_BEFORE_COMEBACK;
    if (activeBefore && artistPlays.length > 0) {
      const lastBefore = await prisma.listeningEvent.groupBy({
        by: ["rawArtistName"],
        where: {
          userId,
          rawArtistName: { in: artistPlays.map((item) => item.rawArtistName) },
          playedAt: { lt: current.start },
        },
        _max: { playedAt: true },
      });
      const lastSeen = new Map<string, Date>();
      for (const row of lastBefore) {
        if (row._max?.playedAt) lastSeen.set(row.rawArtistName, new Date(row._max.playedAt));
      }
      // quem reapareceu pelo disco do dia não voltou sozinho
      const trazidos = doDiaPorArtista(doDia, current.start);
      comebacks = findComebacks(
        artistPlays.filter((item) => !trazidos.has(item.rawArtistName)).map((item) => ({ name: item.rawArtistName, plays: item._count.id })),
        lastSeen,
        current.start,
        { minGapDays: COMEBACK_GAP_DAYS },
      );
    }

    return {
      period,
      topArtists,
      topGenres,
      risingArtists,
      discovery: {
        newArtists,
        newArtistPlayShare: totalPlays > 0 ? Number((newArtistPlays / totalPlays).toFixed(3)) : 0,
      },
      concentration: {
        top5ArtistShare: totalPlays > 0 ? Number((top5Plays / totalPlays).toFixed(2)) : 0,
        top10TrackShare: totalPlays > 0 ? Number((top10TrackPlays / totalPlays).toFixed(2)) : 0,
      },
      totalPlays,
      uniqueArtists,
      uniqueTracks,
      eras,
      mostPlayed: {
        track: topTrack?.rawTrackName
          ? { name: topTrack.rawTrackName, artist: topTrack.rawArtistName, plays: topTrack._count.id }
          : null,
        album: topAlbum?.rawAlbumName
          ? { name: topAlbum.rawAlbumName, artist: topAlbum.rawArtistName, plays: topAlbum._count.id }
          : null,
      },
      outliers,
      comebacks,
      loop,
      transition,
      debuts,
      lateNight,
      binge,
      rackAlbums,
      // só dos artistas que aparecem acima: a referência parte do que tocou de fato
      topTracks: Object.fromEntries(
        [...new Set([
          ...topArtists.slice(0, 5).map((artist) => artist.name),
          ...risingArtists.map((artist) => artist.name),
          ...outliers.map((artist) => artist.name),
          ...(comebacks ?? []).map((artist) => artist.name),
          ...debuts.map((artist) => artist.name),
          ...(binge ? [binge.artist] : []),
        ])].flatMap((name) => (topTrackOf.has(name) ? [[name, topTrackOf.get(name)!]] : [])),
      ),
    };
  }
}
