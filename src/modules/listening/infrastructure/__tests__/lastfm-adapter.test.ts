import { describe, expect, it, vi } from "vitest";
import { LastFmApiError, LastFmHistoryProvider, LastFmProRequiredError } from "../lastfm-adapter";

describe("LastFmHistoryProvider", () => {
  it("filters out nowplaying items and parses completed tracks", async () => {
    const mockResponse = {
      recenttracks: {
        track: [
          {
            artist: { "#text": "Radiohead" },
            name: "Paranoid Android",
            album: { "#text": "OK Computer" },
            "@attr": { nowplaying: "true" },
          },
          {
            artist: { "#text": "Nirvana", mbid: "nirvana-mbid" },
            name: "Smells Like Teen Spirit",
            album: { "#text": "Nevermind", mbid: "release-mbid" },
            mbid: "recording-mbid",
            date: { uts: "1700000000", "#text": "20 Nov 2023, 00:00" },
          },
        ],
        "@attr": {
          user: "testuser",
          page: "1",
          perPage: "200",
          totalPages: "1",
          total: "1",
        },
      },
    };

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => mockResponse,
    });

    const provider = new LastFmHistoryProvider("dummy-key", "TestAgent/1.0");
    const result = await provider.fetchListens({ username: "testuser", page: 1 });

    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toEqual({
      rawArtistName: "Nirvana",
      rawTrackName: "Smells Like Teen Spirit",
      rawAlbumName: "Nevermind",
      playedAtUtcSeconds: 1700000000,
      artistMbid: "nirvana-mbid",
      recordingMbid: "recording-mbid",
      releaseMbid: "release-mbid",
    });
    expect(result.page).toBe(1);
    expect(result.totalPages).toBe(1);
  });

  const proBody = { error: 33, message: "Pro Required - The owner of this API key must have an active Pro subscription to call this method" };

  it("stops at once when Last.fm requires Pro (HTTP 403), without retrying", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 403, text: async () => JSON.stringify(proBody) });
    const provider = new LastFmHistoryProvider("dummy-key");
    await expect(provider.fetchListens({ username: "testuser" })).rejects.toBeInstanceOf(LastFmProRequiredError);
    expect(global.fetch).toHaveBeenCalledOnce();
  });

  it("recognizes the Pro requirement when it comes as HTTP 200 with the error in the body", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => proBody });
    const provider = new LastFmHistoryProvider("dummy-key");
    await expect(provider.fetchListens({ username: "testuser" })).rejects.toThrow("assinatura Pro");
    expect(global.fetch).toHaveBeenCalledOnce();
  });

  it("does not retry other deliberate Last.fm errors", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: false, status: 404, text: async () => JSON.stringify({ error: 6, message: "User not found" }) });
    const provider = new LastFmHistoryProvider("dummy-key");
    await expect(provider.fetchListens({ username: "ninguem" })).rejects.toBeInstanceOf(LastFmApiError);
    expect(global.fetch).toHaveBeenCalledOnce();
  });

  it("does not mistake a track called 'Pro Required' for the error", async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ recenttracks: {
      track: [{ artist: { "#text": "Banda" }, name: "Pro Required", date: { uts: "1700000000", "#text": "" } }],
      "@attr": { user: "testuser", page: "1", perPage: "200", totalPages: "1", total: "1" },
    } }) });
    const result = await new LastFmHistoryProvider("dummy-key").fetchListens({ username: "testuser" });
    expect(result.items.map((item) => item.rawTrackName)).toEqual(["Pro Required"]);
  });
});
