import { afterEach, describe, expect, it, vi } from "vitest";
import { isLastFmProRequired, lastFmReadsPaused, markLastFmProRequired, readLastFmBody, resetLastFmProGate } from "./pro-gate";

describe("o bloqueio do Pro do Last.fm", () => {
  afterEach(() => { resetLastFmProGate(); vi.restoreAllMocks(); });

  it("reconhece o erro 33 com 403, com 200 no corpo e só pelo texto numa resposta de erro", () => {
    expect(isLastFmProRequired(403, { error: 33, message: "Pro Required" })).toBe(true);
    expect(isLastFmProRequired(200, { error: 33, message: "" })).toBe(true);
    expect(isLastFmProRequired(403, null, "Pro Required")).toBe(true);
    expect(isLastFmProRequired(200, null, "Pro Required")).toBe(false);
    expect(isLastFmProRequired(200, { error: 6, message: "Artist not found" })).toBe(false);
    expect(isLastFmProRequired(200, { artist: { name: "Pro Required" } })).toBe(false);
  });

  it("pausa todo mundo por seis horas depois do primeiro esbarrão, e avisa uma vez só", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const now = Date.UTC(2026, 11, 7, 12);
    expect(lastFmReadsPaused(now)).toBe(false);
    markLastFmProRequired(now);
    markLastFmProRequired(now + 1000);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(lastFmReadsPaused(now + 5 * 3600_000)).toBe(true);
    expect(lastFmReadsPaused(now + 7 * 3600_000)).toBe(false);
  });

  it("lê o corpo pelo texto ou pelo json, e marca a pausa quando é o Pro", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const ok = await readLastFmBody({ status: 200, json: async () => ({ artist: { name: "X" } }) });
    expect(ok).toEqual({ body: { artist: { name: "X" } }, proRequired: false });
    expect(lastFmReadsPaused()).toBe(false);
    const blocked = await readLastFmBody({ status: 403, text: async () => JSON.stringify({ error: 33, message: "Pro Required" }) });
    expect(blocked.proRequired).toBe(true);
    expect(lastFmReadsPaused()).toBe(true);
  });
});
