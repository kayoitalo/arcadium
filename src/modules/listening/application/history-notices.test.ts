import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ days: vi.fn(), newest: vi.fn(), spotify: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { classicDay: { findMany: mocks.days }, listeningEvent: { findFirst: mocks.newest } } }));
vi.mock("@/modules/spotify/application/spotify-connection", () => ({ getConnectionStatus: mocks.spotify }));

import { loadHistoryNotices } from "./history-notices";

const now = new Date("2026-12-25T23:00:00Z");
const heardAt = (iso: string) => [{ spotify: { albumId: "a", uri: null, url: null, procurado: true, ouvidas: [{ i: 0, at: Date.parse(iso) / 1000 }] } }];

describe("os avisos do histórico", () => {
  beforeEach(() => {
    mocks.newest.mockResolvedValue({ playedAt: new Date("2026-12-24T23:24:00Z") });
    mocks.days.mockResolvedValue([]);
    mocks.spotify.mockResolvedValue({ configured: true, connected: true, validUntil: "2027-06-12T00:00:00Z" });
  });

  it("says the history is late only when something played after its last listen", async () => {
    expect((await loadHistoryNotices("owner", now)).late).toBe(false);
    mocks.days.mockResolvedValue(heardAt("2026-12-25T18:00:00Z"));
    expect((await loadHistoryNotices("owner", now)).late).toBe(true);
    mocks.days.mockResolvedValue(heardAt("2026-12-25T00:30:00Z"));
    expect((await loadHistoryNotices("owner", now)).late).toBe(false);
  });

  it("warns about the Spotify authorization in the last 30 days, and never without a connection", async () => {
    expect((await loadHistoryNotices("owner", now)).spotifyEnds).toBeNull();
    expect((await loadHistoryNotices("owner", new Date("2027-05-20T12:00:00Z"))).spotifyEnds).toBe("2027-06-12T00:00:00Z");
    mocks.spotify.mockResolvedValue({ configured: true, connected: false });
    expect((await loadHistoryNotices("owner", now)).spotifyEnds).toBeNull();
  });
});
