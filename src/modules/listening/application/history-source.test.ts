import { describe, expect, it } from "vitest";
import { activeHistorySource } from "./history-source";

describe("activeHistorySource", () => {
  it("reads from ListenBrainz when its username is configured", () => {
    expect(activeHistorySource({ LISTENBRAINZ_USERNAME: " kayera " })).toEqual({ provider: "listenbrainz", username: "kayera" });
  });

  it("falls back to Last.fm, with the username coming from whoever calls", () => {
    expect(activeHistorySource({})).toEqual({ provider: "lastfm", username: null });
    expect(activeHistorySource({ LISTENBRAINZ_USERNAME: "  " })).toEqual({ provider: "lastfm", username: null });
  });
});
