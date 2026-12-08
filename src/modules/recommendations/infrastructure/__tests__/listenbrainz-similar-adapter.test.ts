import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ListenBrainzSimilarArtistProvider,
  parseSimilarArtists,
  parseTopRecordings,
  pickExactArtist,
  resetListenBrainzSimilarState,
} from "../listenbrainz-similar-adapter";
import { FallbackSimilarArtistProvider } from "../similar-artist-fallback";
import type { SimilarArtistProvider } from "../../domain/similar-artist-provider.interface";

const TAME = "63aa26c3-d59b-4da4-84ac-716b54f1ef4d";
const ARCTIC = "ada7a83c-e3e1-40f1-93f9-3e73dbc9298a";
const RADIOHEAD = "a74b1b7f-71a5-4011-9441-d0b5e4122711";
const ORIGINAL_FETCH = globalThis.fetch;
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body, headers: new Headers() }) as unknown as Response;

describe("ListenBrainz: leitura das respostas", () => {
  it("keeps the provider order, drops self and other references, and scales match to the closest", () => {
    const payload = [
      { artist_mbid: ARCTIC, name: "Arctic Monkeys", score: 5000, reference_mbid: TAME },
      { artist_mbid: TAME, name: "Tame Impala", score: 9000, reference_mbid: TAME },
      { artist_mbid: RADIOHEAD, name: "Radiohead", score: 2500, reference_mbid: TAME },
      { artist_mbid: RADIOHEAD, name: "Outro", score: 2400, reference_mbid: ARCTIC },
      { name: "Sem MBID", score: 1 },
    ];
    const { artists, mbids } = parseSimilarArtists(payload, TAME, 5);
    expect(artists).toEqual([
      { name: "Arctic Monkeys", match: 1, rawMatch: 5000 },
      { name: "Radiohead", match: 0.5, rawMatch: 2500 },
    ]);
    expect(mbids).toEqual([["Arctic Monkeys", ARCTIC], ["Radiohead", RADIOHEAD]]);
    expect(parseSimilarArtists({ error: "x" }, TAME, 5).artists).toEqual([]);
  });

  it("reads only the recordings the artist leads, once per title, under the name asked for", () => {
    const row = (name: string, mbids: string[], credit = "Arctic Monkeys") => ({
      recording_name: name, artist_name: credit, artist_mbids: mbids, artists: mbids.map((id) => ({ artist_credit_name: id === ARCTIC ? "Arctic Monkeys" : "Outro", artist_mbid: id })),
    });
    const payload = [
      row("I Bet You Look Good on the Dancefloor", [ARCTIC]),
      row("Do I Wanna Know?", [ARCTIC]),
      row("Do I Wanna Know?", [ARCTIC]),
      row("Participação", [RADIOHEAD], "Outro"),
      row("Participação no disco de outro", [RADIOHEAD, ARCTIC], "Outro & Arctic Monkeys"),
      row("Com convidado", [ARCTIC, RADIOHEAD], "Arctic Monkeys & Outro"),
    ];
    expect(parseTopRecordings(payload, ARCTIC, 5)).toEqual([
      { artistName: "Arctic Monkeys", trackName: "I Bet You Look Good on the Dancefloor" },
      { artistName: "Arctic Monkeys", trackName: "Do I Wanna Know?" },
      { artistName: "Arctic Monkeys", trackName: "Com convidado" },
    ]);
    expect(parseTopRecordings(payload, ARCTIC, 1)).toHaveLength(1);
    expect(parseTopRecordings(payload, ARCTIC, 1, "The Arctic Monkeys")[0].artistName).toBe("The Arctic Monkeys");
  });

  it("accepts a MusicBrainz match only when exactly one artist has that name", () => {
    expect(pickExactArtist({ artists: [{ id: TAME, name: "Tame Impala" }, { id: ARCTIC, name: "Tame Impala Tribute" }] }, "tame impala")).toBe(TAME);
    expect(pickExactArtist({ artists: [{ id: TAME, name: "Nirvana" }, { id: ARCTIC, name: "Nirvana" }] }, "Nirvana")).toBeNull();
    expect(pickExactArtist({ artists: [] }, "Ninguém")).toBeNull();
  });
});

describe("ListenBrainzSimilarArtistProvider", () => {
  beforeEach(() => resetListenBrainzSimilarState());
  afterEach(() => { globalThis.fetch = ORIGINAL_FETCH; });

  it("uses the database MBID, then learns the similar artists' MBIDs for their top tracks", async () => {
    const fetchSpy = vi.fn(async (url: string) => url.includes("similar-artists")
      ? json([{ artist_mbid: ARCTIC, name: "Arctic Monkeys", score: 10, reference_mbid: TAME }])
      : json([{ recording_name: "505", artist_name: "Arctic Monkeys", artist_mbids: [ARCTIC] }]));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const findMbid = vi.fn(async (name: string) => name === "Tame Impala" ? TAME : null);
    const provider = new ListenBrainzSimilarArtistProvider({ findMbid, minIntervalMs: 0, musicBrainzIntervalMs: 0 });

    expect(await provider.getSimilarArtists("Tame Impala", 5)).toEqual([{ name: "Arctic Monkeys", match: 1, rawMatch: 10 }]);
    expect(await provider.getTopTracks("Arctic Monkeys", 3)).toEqual([{ artistName: "Arctic Monkeys", trackName: "505" }]);
    expect(findMbid).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls.map(([url]) => new URL(url).host)).toEqual(["labs.api.listenbrainz.org", "api.listenbrainz.org"]);
    expect(await provider.getArtistReach()).toBeNull();
  });

  it("asks MusicBrainz when the name is unknown, and a busy MusicBrainz is not 'does not exist'", async () => {
    let busy = true;
    const fetchSpy = vi.fn(async (url: string) => {
      if (url.includes("musicbrainz.org")) return busy ? json({}, 503) : json({ artists: [{ id: TAME, name: "Tame Impala" }] });
      return json([{ artist_mbid: ARCTIC, name: "Arctic Monkeys", score: 1, reference_mbid: TAME }]);
    });
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const provider = new ListenBrainzSimilarArtistProvider({ findMbid: async () => null, minIntervalMs: 0, musicBrainzIntervalMs: 0 });

    expect(await provider.getSimilarArtists("Tame Impala", 5)).toEqual([]);
    busy = false;
    expect(await provider.getSimilarArtists("Tame Impala", 5)).toHaveLength(1);
  });

  it("sends the token only to the main API, which asks for it on uncached reads", async () => {
    const fetchSpy = vi.fn(async (url: string) => url.includes("similar-artists")
      ? json([{ artist_mbid: ARCTIC, name: "Arctic Monkeys", score: 1, reference_mbid: TAME }])
      : json([{ recording_name: "505", artist_name: "Arctic Monkeys", artist_mbids: [ARCTIC] }]));
    globalThis.fetch = fetchSpy as unknown as typeof fetch;
    const provider = new ListenBrainzSimilarArtistProvider({ findMbid: async () => TAME, minIntervalMs: 0, token: "segredo" });
    await provider.getSimilarArtists("Tame Impala", 1);
    await provider.getTopTracks("Arctic Monkeys", 1);
    const auth = fetchSpy.mock.calls.map((call) => (call as unknown as [string, RequestInit])[1].headers as Record<string, string>).map((h) => h.Authorization);
    expect(auth).toEqual([undefined, "Token segredo"]);
  });

  it("degrades to an empty list when ListenBrainz fails", async () => {
    globalThis.fetch = vi.fn(async () => { throw new Error("rede fora"); }) as unknown as typeof fetch;
    const provider = new ListenBrainzSimilarArtistProvider({ findMbid: async () => TAME, minIntervalMs: 0 });
    await expect(provider.getSimilarArtists("Tame Impala", 5)).resolves.toEqual([]);
    expect(provider.getDiagnostics().failures).toBe(1);
  });
});

describe("FallbackSimilarArtistProvider", () => {
  const stub = (name: string, configured = true): SimilarArtistProvider & { calls: string[] } => {
    const calls: string[] = [];
    return {
      calls,
      isConfigured: () => configured,
      getSimilarArtists: async () => { calls.push("similar"); return name === "lastfm" ? [] : [{ name: `de ${name}`, match: 1 }]; },
      getTopTracks: async () => { calls.push("top"); return [{ artistName: name, trackName: "faixa" }]; },
      getArtistReach: async () => (name === "lastfm" ? { listeners: 10 } : null),
      getDiagnostics: () => ({ externalAttempts: 1, cacheHits: 0, failures: 0, coalesced: 0, skippedAfterFailure: 0, deadlineStops: 0 }),
    };
  };

  it("keeps Last.fm while it answers", async () => {
    const lastfm = stub("lastfm"); const lb = stub("listenbrainz");
    const provider = new FallbackSimilarArtistProvider(lastfm, lb, () => false);
    expect(await provider.getTopTracks("X", 1)).toEqual([{ artistName: "lastfm", trackName: "faixa" }]);
    expect(await provider.getArtistReach("X")).toEqual({ listeners: 10 });
    expect(lb.calls).toEqual([]);
    expect(provider.getDiagnostics().externalAttempts).toBe(2);
  });

  it("asks ListenBrainz the same question the moment Last.fm hits the Pro wall", async () => {
    let blocked = false;
    const lastfm = { ...stub("lastfm"), getSimilarArtists: async () => { blocked = true; return []; } };
    const lb = stub("listenbrainz");
    const provider = new FallbackSimilarArtistProvider(lastfm, lb, () => blocked);
    expect(await provider.getSimilarArtists("X", 5)).toEqual([{ name: "de listenbrainz", match: 1 }]);
    expect(await provider.getTopTracks("X", 1)).toEqual([{ artistName: "listenbrainz", trackName: "faixa" }]);
    expect(await provider.getArtistReach("X")).toBeNull();
  });

  it("also asks ListenBrainz when Last.fm fails for another reason, but not when it just doesn't know", async () => {
    let failures = 0;
    let failing = true;
    const lastfm = { ...stub("lastfm"), getSimilarArtists: async () => { if (failing) failures++; return []; },
      getDiagnostics: () => ({ externalAttempts: 0, cacheHits: 0, failures, coalesced: 0, skippedAfterFailure: 0, deadlineStops: 0 }) };
    const lb = stub("listenbrainz");
    const provider = new FallbackSimilarArtistProvider(lastfm, lb, () => false);
    expect(await provider.getSimilarArtists("X", 5)).toEqual([{ name: "de listenbrainz", match: 1 }]);
    failing = false;
    expect(await provider.getSimilarArtists("Y", 5)).toEqual([]);
    expect(lb.calls).toEqual(["similar"]);
  });

  it("goes straight to ListenBrainz without a Last.fm key", async () => {
    const lastfm = stub("lastfm", false); const lb = stub("listenbrainz");
    const provider = new FallbackSimilarArtistProvider(lastfm, lb, () => false);
    expect(provider.isConfigured()).toBe(true);
    expect(await provider.getSimilarArtists("X", 5)).toEqual([{ name: "de listenbrainz", match: 1 }]);
    expect(lastfm.calls).toEqual([]);
  });
});
