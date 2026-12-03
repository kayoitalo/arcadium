import { afterEach, describe, expect, it, vi } from "vitest";
import { ListenBrainzError, ListenBrainzHistoryProvider, historyStyleTitle, toListenItem } from "../listenbrainz-adapter";

// o formato real da API (kayera, 2/dez/2026), enxugado
const listen = (listenedAt: number, overrides: Record<string, unknown> = {}) => ({
  listened_at: listenedAt,
  track_metadata: {
    artist_name: "Toquinho, Vinícius de Moraes",
    track_name: "Onde Anda Você",
    release_name: "20 Grandes Sucessos De Toquinho & Vinicius",
    additional_info: { artist_names: ["Toquinho", "Vinícius de Moraes"], music_service: "spotify.com" },
    mbid_mapping: {
      recording_mbid: "rec-1",
      release_mbid: "rel-1",
      artists: [
        { artist_credit_name: "Toquinho", artist_mbid: "toquinho-mbid", join_phrase: ", " },
        { artist_credit_name: "Vinícius de Moraes", artist_mbid: "vinicius-mbid", join_phrase: "" },
      ],
    },
    ...overrides,
  },
});
const page = (listens: unknown[]) => ({ ok: true, status: 200, json: async () => ({ payload: { count: listens.length, listens } }) });

afterEach(() => vi.unstubAllGlobals());

describe("toListenItem", () => {
  it("keeps the primary artist, like the Last.fm history did, with its own MBID", () => {
    expect(toListenItem(listen(1796259400) as never)).toEqual({
      rawArtistName: "Toquinho",
      rawTrackName: "Onde Anda Você",
      rawAlbumName: "20 Grandes Sucessos De Toquinho & Vinicius",
      playedAtUtcSeconds: 1796259400,
      artistMbid: "toquinho-mbid",
      recordingMbid: "rec-1",
      releaseMbid: "rel-1",
    });
  });

  it("works before ListenBrainz maps the listen to MusicBrainz", () => {
    const item = toListenItem(listen(1, { artist_name: "Novos Baianos", additional_info: { artist_names: ["Novos Baianos"] }, mbid_mapping: null }) as never);
    expect(item).toMatchObject({ rawArtistName: "Novos Baianos", artistMbid: undefined, recordingMbid: undefined });
  });
});

describe("historyStyleTitle", () => {
  it("writes the remaster suffix the way the Last.fm history stored it", () => {
    expect(historyStyleTitle("Sabbath Bloody Sabbath (2009 Remaster)")).toBe("Sabbath Bloody Sabbath - 2009 Remaster");
    expect(historyStyleTitle("Would? (2022 Remaster)")).toBe("Would? - 2022 Remaster");
    expect(historyStyleTitle("Liberian Girl (2012 Remastered Version)")).toBe("Liberian Girl - 2012 Remastered Version");
    expect(historyStyleTitle("Zombie (Remastered 2025)")).toBe("Zombie - Remastered 2025");
  });

  it("leaves everything else alone", () => {
    expect(historyStyleTitle("Numb (Live)")).toBe("Numb (Live)");
    expect(historyStyleTitle("Samurai (feat. Stevie Wonder)")).toBe("Samurai (feat. Stevie Wonder)");
    expect(historyStyleTitle("Onde Anda Você")).toBe("Onde Anda Você");
  });
});

describe("ListenBrainzHistoryProvider", () => {
  it("walks back with max_ts and stops at `from`, never returning what is older", async () => {
    const newest = Array.from({ length: 1000 }, (_, index) => listen(2000 - index)); // 2000 … 1001
    const older = [listen(1000), listen(999), listen(900)];
    const fetchMock = vi.fn().mockResolvedValueOnce(page(newest)).mockResolvedValueOnce(page(older));
    vi.stubGlobal("fetch", fetchMock);

    const result = await new ListenBrainzHistoryProvider({ userAgent: "test" }).fetchListens({ username: "kayera", from: 999 });

    expect(result.items.map((item) => item.playedAtUtcSeconds).at(-1)).toBe(1000);
    expect(result.items).toHaveLength(1001);
    expect(result.totalPages).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[1][0])).toContain("max_ts=1001");
  });

  it("returns nothing on a second page: everything comes in the first", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect((await new ListenBrainzHistoryProvider().fetchListens({ username: "kayera", page: 2 })).items).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("names the user when the profile does not exist, without retrying", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 404, text: async () => "", headers: new Headers() });
    vi.stubGlobal("fetch", fetchMock);
    await expect(new ListenBrainzHistoryProvider().fetchListens({ username: "ninguem" })).rejects.toThrow(ListenBrainzError);
    await expect(new ListenBrainzHistoryProvider().fetchListens({ username: "ninguem" })).rejects.toThrow('"ninguem" não encontrado');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
