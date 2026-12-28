import { describe, expect, it } from "vitest";
import { mergeLoved, readListenBrainzLoved, readLovedTracks } from "./loved-tracks";

describe("♥ do ListenBrainz", () => {
  it("reads score 1 with the main artist and skips the rest", () => {
    const payload = { count: 3, feedback: [
      { score: 1, track_metadata: { artist_name: "Kaskade & Punctual feat. Poppy Baskcomb", track_name: "Heaven Knows",
        mbid_mapping: { artists: [{ artist_credit_name: "Kaskade" }, { artist_credit_name: "Punctual" }] } } },
      { score: 1, track_metadata: { artist_name: "Sia", track_name: "Chandelier" } },
      { score: -1, track_metadata: { artist_name: "Odiado", track_name: "Nunca Mais" } },
      { score: 1, track_metadata: null },
    ] };
    expect(readListenBrainzLoved(payload)).toEqual([
      { artistName: "Kaskade", trackName: "Heaven Knows" },
      { artistName: "Sia", trackName: "Chandelier" },
    ]);
    expect(readListenBrainzLoved(undefined)).toEqual([]);
  });

  it("merges both sources without repeating a track, keeping the first one's order", () => {
    const lb = [{ artistName: "Sia", trackName: "Chandelier" }];
    const lastfm = [{ artistName: "sia", trackName: "chandelier" }, { artistName: "Ramones", trackName: "Blitzkrieg Bop" }];
    expect(mergeLoved(lb, lastfm)).toEqual([lb[0], lastfm[1]]);
  });
});
import { declaredSeeds, representativeTracks } from "@/modules/recommendations/domain/taste-profile";
import { trackFeedbackKey } from "@/modules/recommendations/domain/feedback";

describe("readLovedTracks", () => {
  it("reads the list and skips entries without a name or artist", () => {
    const payload = { lovedtracks: { track: [
      { name: "Song A", artist: { name: "Artist A" } },
      { name: "", artist: { name: "Artist B" } },
      { name: "Song C", artist: {} },
    ] } };
    expect(readLovedTracks(payload)).toEqual([{ artistName: "Artist A", trackName: "Song A" }]);
  });
  it("accepts the single-object shape Last.fm uses for one track, and garbage", () => {
    expect(readLovedTracks({ lovedtracks: { track: { name: "Só", artist: { "#text": "Um" } } } })).toEqual([{ artistName: "Um", trackName: "Só" }]);
    expect(readLovedTracks(null)).toEqual([]);
  });
});

describe("declaredSeeds", () => {
  const list = (prefix: string, length: number) => Array.from({ length }, (_, index) => ({ artistName: `${prefix}${index}`, trackName: `T${index}` }));
  const none = () => 0;
  it("keeps only the 20 most recent of each source and starts somewhere new each day", () => {
    const loved = list("L", 30);
    const today = declaredSeeds(loved, [], none, new Date("2026-11-21T12:00:00Z"));
    const tomorrow = declaredSeeds(loved, [], none, new Date("2026-11-22T12:00:00Z"));
    expect(today).toHaveLength(20);
    expect(new Set(today.map((track) => track.artistName))).toEqual(new Set(loved.slice(0, 20).map((track) => track.artistName)));
    expect(tomorrow[0]).not.toEqual(today[0]);
  });
  it("alternates the Last.fm ♥ and the Spotify Curtidas, tagging each", () => {
    const seeds = declaredSeeds(list("L", 2), list("S", 3), none, new Date(0));
    expect(seeds.map((seed) => seed.region)).toEqual(["loved", "saved", "loved", "saved", "saved"]);
  });
  it("o que a pessoa amou no Clássico entra na fila e abre dia sim, dia não", () => {
    const classic = [{ artistName: "C", trackName: "Cais", region: "classic_favorite" as const }];
    const regioes = (dia: number) => declaredSeeds(list("L", 1), list("S", 1), none, new Date(dia * 86_400_000), classic).map((seed) => seed.region);
    expect(regioes(0)).toEqual(["classic_favorite", "loved", "saved"]);
    expect(regioes(1)).toEqual(["loved", "saved", "classic_favorite"]);
  });
  it("puts Curtidas that barely played ahead of the ones already in heavy rotation", () => {
    const saved = [{ artistName: "Muito", trackName: "Tocada" }, { artistName: "Quase", trackName: "Nunca" }];
    const seeds = declaredSeeds([], saved, (artist) => (artist === "Muito" ? 80 : 1), new Date(0));
    expect(seeds.map((seed) => seed.artistName)).toEqual(["Quase", "Muito"]);
  });
});

describe("loved tracks as seeds", () => {
  const slice = (tracks: Array<[string, string, number]>) => ({ artists: [], genres: [], totalPlays: 0,
    tracks: tracks.map(([artistName, trackName, plays]) => ({ artistName, trackName, plays, region: "long_term" as const })) });
  it("takes one of the seed slots for a loved track, after the in-app likes", () => {
    const seeds = representativeTracks(slice([["Long", "L", 50]]) as never, slice([["Recent", "R", 9]]) as never,
      [{ artistName: "Liked", trackName: "Curti" }], new Map(), 4, [{ artistName: "Loved", trackName: "Coração" }]);
    expect(seeds.map((seed) => [seed.artistName, seed.region])).toEqual([["Liked", "feedback"], ["Loved", "loved"], ["Recent", "long_term"], ["Long", "long_term"]]);
  });
  it("never seeds from a loved track the listener disliked here", () => {
    const seeds = representativeTracks(slice([]) as never, slice([]) as never, [], new Map([[trackFeedbackKey("Loved", "Coração"), "DISLIKED" as never]]), 4,
      [{ artistName: "Loved", trackName: "Coração" }]);
    expect(seeds).toEqual([]);
  });
});
