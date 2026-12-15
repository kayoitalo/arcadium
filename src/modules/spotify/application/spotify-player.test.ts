import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
const { faixaNoDisco, readAlbumSearch, readNowPlaying, readRecentlyPlayed } = await import("./spotify-player");

const track = { name: "Time", duration_ms: 413_000, track_number: 4, disc_number: 1, artists: [{ name: "Pink Floyd" }], album: { id: "dsotm", uri: "spotify:album:dsotm" } };

describe("tocar a partir de uma faixa", () => {
  it("acha a faixa pelo nome no disco do Spotify, mesmo noutra posição ou com etiqueta de remaster", () => {
    const payload = { items: [{ name: "Intro (Bonus)", uri: "spotify:track:0" }, { name: "Speak To Me", uri: "spotify:track:1" }, { name: "Time - 2023 Remaster", uri: "spotify:track:4" }] };
    expect(faixaNoDisco(payload, "Time")).toBe("spotify:track:4");
    expect(faixaNoDisco(payload, "Money")).toBeNull();
    expect(faixaNoDisco(null, "Time")).toBeNull();
  });
});

describe("as tocadas recentes do Spotify", () => {
  it("viram audições com o começo da faixa, o disco e se tocou com o disco como contexto", () => {
    const listens = readRecentlyPlayed({ items: [
      { track, played_at: "2026-12-14T15:06:53.000Z", context: { type: "album", uri: "spotify:album:dsotm" } },
      { track: { ...track, name: "Money", track_number: 5 }, played_at: "2026-12-14T15:20:00Z", context: { type: "playlist", uri: "spotify:playlist:p" } },
    ] });
    expect(listens[0]).toMatchObject({ artist: "Pink Floyd", track: "Time", albumId: "dsotm", trackNumber: 4, durationSec: 413, fromAlbum: true });
    // o played_at é tratado como o fim: o começo é ele menos a duração
    expect(listens[0].at).toBe(Date.parse("2026-12-14T15:06:53Z") / 1000 - 413);
    expect(listens[1].fromAlbum).toBe(false);
  });
  it("ignora o item quebrado e o payload estranho", () => {
    expect(readRecentlyPlayed({ items: [{ track: { name: "" }, played_at: "x" }] })).toEqual([]);
    expect(readRecentlyPlayed(null)).toEqual([]);
  });
});

describe("o que toca agora no Spotify", () => {
  it("lê a faixa, a posição e se está tocando", () => {
    expect(readNowPlaying({ is_playing: true, progress_ms: 61_000, currently_playing_type: "track", item: track, context: { type: "album", uri: "spotify:album:dsotm" } }))
      .toMatchObject({ track: "Time", trackNumber: 4, progressMs: 61_000, durationMs: 413_000, isPlaying: true, fromAlbum: true });
  });
  it("anúncio ou episódio não é faixa", () => {
    expect(readNowPlaying({ is_playing: true, progress_ms: 1, currently_playing_type: "ad", item: null })).toBeNull();
    expect(readNowPlaying({ is_playing: true, currently_playing_type: "episode", item: { name: "Ep" } })).toBeNull();
  });
});

describe("a busca de discos", () => {
  it("lê o disco com o link, o ano e o número de faixas", () => {
    const [album] = readAlbumSearch({ albums: { items: [{ id: "a1", uri: "spotify:album:a1", name: "Clube da Esquina", album_type: "album", release_date: "1972-03-01", total_tracks: 21, artists: [{ name: "Milton Nascimento" }, { name: "Lô Borges" }], external_urls: { spotify: "https://open.spotify.com/album/a1" } }, { id: "" }] } });
    expect(album).toEqual({ id: "a1", uri: "spotify:album:a1", url: "https://open.spotify.com/album/a1", name: "Clube da Esquina", artists: ["Milton Nascimento", "Lô Borges"], year: 1972, totalTracks: 21, albumType: "album" });
  });
});
