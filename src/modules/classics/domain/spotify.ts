import { editionlessTitle, recordingText, sameRecordingText } from "@/lib/music/recording-match";
import type { ClassicAlbum } from "./catalog";
import { artistMatches, trackIndex, type ClassicTrack, type Listen } from "./progress";

/**
 * O que o Spotify deixa no dia do Clássico, e só isso: o disco achado lá (pra
 * tocar, guardar e abrir) e as faixas do disco do dia ouvidas por lá, como
 * índice e hora. Nenhum nome, nenhuma outra faixa: o mínimo pra contar o dia
 * depois que as 50 tocadas que o Spotify guarda já passaram.
 */
export interface DaySpotify {
  /** null: procurou e o Spotify não tem o disco (ou ainda não procurou: ver `procurado`). */
  albumId: string | null;
  uri: string | null;
  url: string | null;
  ouvidas: Array<{ i: number; at: number }>;
  /** false: as ouvidas chegaram antes do disco ser achado (a busca falhou); a próxima visita procura de novo. */
  procurado: boolean;
}

/** Uma tocada do Spotify do jeito que o Clássico precisa. */
export interface SpotifyPlay { artist: string; artists: string[]; track: string; at: number; albumId: string | null; trackNumber: number; discNumber: number }

export interface SpotifyAlbumCandidate { id: string; uri: string; url: string; name: string; artists: string[]; year: number | null; totalTracks: number; albumType: string }

const AO_VIVO = /\b(live|ao vivo|en vivo)\b/i;
const OUTRO_DISCO = /\b(remix(es|ed)?|reworks?|tribute|tributo|karaoke|instrumentals?|covers?|sped up|slowed)\b/i;

export const readDaySpotify = (raw: unknown): DaySpotify | null => {
  if (!raw || typeof raw !== "object") return null;
  const value = raw as Partial<DaySpotify>;
  return { albumId: value.albumId ?? null, uri: value.uri ?? null, url: value.url ?? null,
    ouvidas: Array.isArray(value.ouvidas) ? value.ouvidas.filter((o) => Number.isInteger(o?.i) && Number.isFinite(o?.at)) : [],
    procurado: value.procurado !== false };
};

/**
 * O disco do catálogo no Spotify: o mesmo artista, o mesmo título (sem a
 * etiqueta de edição), e não o ao vivo, o remix ou o single com o nome dele.
 * Entre os que sobram, o do ano do disco e do tamanho original primeiro.
 */
export function pickSpotifyAlbum(hits: SpotifyAlbumCandidate[], album: Pick<ClassicAlbum, "title" | "artist" | "year" | "tracks" | "live">): SpotifyAlbumCandidate | null {
  const titulo = recordingText(editionlessTitle(album.title));
  // num disco ao vivo, o "live" no nome é o próprio disco; remix, tributo e karaokê continuam de fora
  const marca = (name: string) => OUTRO_DISCO.test(name) || (!album.live && AO_VIVO.test(name));
  const outro = (name: string) => marca(name) && !marca(album.title);
  const ok = hits.filter((hit) => hit.albumType !== "single" || album.tracks <= 3)
    .filter((hit) => hit.artists.some((artist) => artistMatches([album.artist], artist)))
    .filter((hit) => !outro(hit.name))
    .filter((hit) => recordingText(editionlessTitle(hit.name)) === titulo || sameRecordingText(album.title, hit.name));
  const nota = (hit: SpotifyAlbumCandidate) =>
    (hit.year === album.year ? 0 : 1) * 100 + Math.abs(hit.totalTracks - album.tracks) + (sameRecordingText(album.title, hit.name) ? 0 : 0.5);
  return [...ok].sort((x, y) => nota(x) - nota(y))[0] ?? null;
}

/**
 * As tocadas do Spotify que são faixas do disco do dia. Casa pelo nome, como o
 * histórico; quando o nome não bate mas a tocada é do próprio disco achado no
 * Spotify, vale o número da faixa (no disco 1, dentro da edição).
 */
export function spotifyOuvidas(plays: SpotifyPlay[], tracks: ClassicTrack[], artists: string[], albumId: string | null): Array<{ i: number; at: number }> {
  return plays.flatMap((play) => {
    let i = trackIndex(tracks, artists, play);
    if (i < 0 && albumId && play.albumId === albumId && play.discNumber === 1 && play.trackNumber >= 1 && play.trackNumber <= tracks.length) i = play.trackNumber - 1;
    return i >= 0 ? [{ i, at: play.at }] : [];
  });
}

/** As ouvidas guardadas mais as novas, sem repetir a mesma tocada (mesma faixa, menos de um minuto de diferença). */
export function juntarOuvidas(antes: Array<{ i: number; at: number }>, novas: Array<{ i: number; at: number }>): Array<{ i: number; at: number }> {
  const todas = [...antes];
  for (const nova of novas) if (!todas.some((o) => o.i === nova.i && Math.abs(o.at - nova.at) < 60)) todas.push(nova);
  return todas.sort((x, y) => x.at - y.at);
}

/**
 * O histórico do dia com as ouvidas do Spotify. A mesma tocada pode chegar
 * pelos dois lados (o ListenBrainz é alimentado pelo próprio Spotify), com a
 * hora um pouco diferente: a do Spotify só entra se a mesma faixa não tocou,
 * no histórico, dentro da duração dela.
 */
export function comSpotify(listens: Listen[], ouvidas: Array<{ i: number; at: number }>, tracks: ClassicTrack[], artists: string[]): Listen[] {
  if (!ouvidas.length || !tracks.length) return listens;
  const doDisco = listens.map((listen) => ({ at: listen.at, i: trackIndex(tracks, artists, listen) }));
  const extra = ouvidas.filter((o) => tracks[o.i] && !doDisco.some((l) => l.i === o.i && Math.abs(l.at - o.at) < tracks[o.i].durationSec + 90))
    .map((o) => ({ artist: artists[0], track: tracks[o.i].name, at: o.at }));
  return extra.length ? [...listens, ...extra] : listens;
}
