import { describe, expect, it } from "vitest";
import { readListenBrainzPlayingNow, readNowPlaying } from "./now-playing";

describe("tocando agora pelo ListenBrainz", () => {
  const listen = (meta: object) => ({ payload: { count: 1, playing_now: true, listens: [{ playing_now: true, track_metadata: meta }] } });

  it("reads the playing track with the main artist, like the history keeps it", () => {
    expect(readListenBrainzPlayingNow(listen({
      artist_name: "Toquinho, Vinícius de Moraes", track_name: "Tarde em Itapoã", release_name: "Toquinho & Vinícius",
      additional_info: { artist_names: ["Toquinho", "Vinícius de Moraes"] },
    }))).toEqual({ track: "Tarde em Itapoã", artist: "Toquinho", album: "Toquinho & Vinícius", coverUrl: null });
  });

  it("points the cover at the Cover Art Archive when the release is known", () => {
    expect(readListenBrainzPlayingNow(listen({
      artist_name: "Tame Impala", track_name: "Let It Happen", release_name: "Currents", mbid_mapping: { release_mbid: "abc-123" },
    }))?.coverUrl).toBe("https://coverartarchive.org/release/abc-123/front-250");
  });

  it("returns nothing when nothing is playing, or the payload is broken", () => {
    expect(readListenBrainzPlayingNow({ payload: { count: 0, listens: [], playing_now: true } })).toBeNull();
    expect(readListenBrainzPlayingNow(listen({ artist_name: "Sem Faixa" }))).toBeNull();
    expect(readListenBrainzPlayingNow(null)).toBeNull();
  });
});

const track = (attr?: object, image = "https://lastfm.freetls.fastly.net/i/u/300x300/abc.jpg") => ({
  name: "Can't Stop", artist: { "#text": "Red Hot Chili Peppers" }, album: { "#text": "By the Way" },
  image: [{ size: "small", "#text": "" }, { size: "extralarge", "#text": image }], ...(attr ? { "@attr": attr } : {}),
});

describe("tocando agora", () => {
  it("reads the first track only when Last.fm marks it as now playing", () => {
    expect(readNowPlaying({ recenttracks: { track: [track({ nowplaying: "true" }), track()] } })).toEqual({
      track: "Can't Stop", artist: "Red Hot Chili Peppers", album: "By the Way", coverUrl: "https://lastfm.freetls.fastly.net/i/u/300x300/abc.jpg",
    });
    expect(readNowPlaying({ recenttracks: { track: [track()] } })).toBeNull();
    expect(readNowPlaying({})).toBeNull();
  });

  it("does not treat Last.fm's grey star as a cover", () => {
    const star = "https://lastfm.freetls.fastly.net/i/u/300x300/2a96cbd8b46e442fc41c2b86b821562f.png";
    expect(readNowPlaying({ recenttracks: { track: track({ nowplaying: "true" }, star) } })?.coverUrl).toBeNull();
  });
});
