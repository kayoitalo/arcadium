import { describe, expect, it, vi } from "vitest";
import type { Evidence } from "@/modules/conversation/domain/conversation.types";

vi.mock("@/components/amigo/measure", () => ({
  boxOf: () => ({ left: 40, top: 20, width: 120, height: 34 }),
  textLines: () => ({ lines: [{ left: 40, right: 160, capTop: 24, baseline: 38 }], size: 18 }),
}));

const { canetaDaProva, juntas } = await import("./caneta-das-provas");
const cover = { url: null, title: "x", artist: "x" };
const c = { cover, lastAt: "", previewUrl: null, previewTrack: null, artist: "x", plays: 3 };
const provas = {
  loop: { ...c, kind: "loop", track: "x", times: 7, plays: [] },
  comeback: { ...c, kind: "comeback", awayFor: "9 meses", lastBefore: "a", firstBack: "b" },
  debut: { ...c, kind: "debut", firstAt: "a", firstTrack: "b" },
  night: { ...c, kind: "night", from: "01:12", to: "03:40", steps: [{ artist: "x", track: "y", when: "z" }] },
  outlier: { ...c, kind: "outlier", genre: "x", dominant: [] },
} as unknown as Record<string, Evidence>;

describe("canetaDaProva", () => {
  const node = {} as HTMLElement;
  const desenha = (evidence: Evidence, live: boolean) => canetaDaProva(evidence, () => node, {} as DOMRect, { index: 2, live, dim: false, thin: 2 });

  it.each(Object.keys(provas))("%s nunca fica sem caneta, e com som vira corda", (kind) => {
    const parada = desenha(provas[kind], false);
    expect(parada.gestures.length).toBeGreaterThan(0);
    expect(parada.gestures.every((gesture) => gesture.id.startsWith("2:"))).toBe(true);
    expect(parada.wave).toBeNull();
    expect(desenha(provas[kind], true).wave).not.toBeNull();
  });

  it("conta um risquinho por vez que a faixa tocou", () => {
    expect(desenha(provas.loop, false).gestures[0].strokes).toHaveLength(7);
  });

  it("junta duas caixas numa só", () => {
    expect(juntas({ left: 10, top: 5, width: 20, height: 10 }, { left: 40, top: 0, width: 10, height: 10 })).toEqual({ left: 10, top: 0, width: 40, height: 15 });
  });
});
