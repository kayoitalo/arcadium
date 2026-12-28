import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ find: vi.fn(), remove: vi.fn(), lock: vi.fn() }));
vi.mock("@/lib/db/prisma", () => {
  const prisma = { listeningEvent: { findMany: mocks.find, deleteMany: mocks.remove }, $queryRaw: mocks.lock, $transaction: (work: (tx: unknown) => unknown) => work(prisma) };
  return { prisma };
});

import { loadRepeatedPlays, removeRepeatedPlays } from "./repeated-plays";

const event = (id: string, seconds: number, rawTrackName: string) => ({
  id, playedAt: new Date(Date.UTC(2026, 11, 14, 12) + seconds * 1000), provider: "listenbrainz", rawArtistName: "Pink Floyd", rawTrackName, rawAlbumName: null, track: null,
});

describe("tirar as audições em dobro", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.find.mockResolvedValue([event("time", 0, "Time"), event("money", 420, "Money"), event("time-fim", 420, "Time")]);
    mocks.lock.mockResolvedValue([{ status: "ACTIVE" }]);
    mocks.remove.mockResolvedValue({ count: 1 });
  });

  it("shows the count without deleting anything", async () => {
    expect(await loadRepeatedPlays("owner")).toEqual({ total: 3, repeated: 1, months: [{ month: "2026-12", plays: 1 }] });
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("removes only the copies, only from this account, and keeps the first play", async () => {
    expect(await removeRepeatedPlays("owner", 1)).toEqual({ status: "done", removed: 1 });
    expect(mocks.remove).toHaveBeenCalledWith({ where: { userId: "owner", id: { in: ["time-fim"] } } });
  });

  it("refuses when the count is not the one the person saw, or a sync is running", async () => {
    expect(await removeRepeatedPlays("owner", 7)).toEqual({ status: "changed", repeated: 1 });
    mocks.lock.mockResolvedValue([{ status: "SYNCING" }]);
    expect(await removeRepeatedPlays("owner", 1)).toEqual({ status: "syncing" });
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});
