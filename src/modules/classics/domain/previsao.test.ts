import { describe, expect, it } from "vitest";
import { CLASSIC_GENRES } from "./catalog";
import { PREVISAO, previsaoDoDia } from "./previsao";

describe("a previsão do tempo", () => {
  it("todo caderno tem frases, e todas cabem na orelha", () => {
    for (const genre of CLASSIC_GENRES.filter((g) => g !== "mistura")) {
      const frases = PREVISAO[genre as keyof typeof PREVISAO];
      expect(frases.length, genre).toBeGreaterThanOrEqual(3);
      for (const f of frases) { expect(f.t.length, f.t).toBeLessThanOrEqual(26); expect(f.d.length, f.d).toBeLessThanOrEqual(36); }
    }
  });
  it("a tacada abre o céu, as quebras trazem nuvem, e o dia muda a primeira frase", () => {
    expect(previsaoDoDia("metal", "2026-12-09", { tacada: true, quebras: 0 }).frases[0].t).toBe("Céu de brigadeiro");
    const nublado = previsaoDoDia("metal", "2026-12-09", { tacada: false, quebras: 2 });
    expect(nublado.nuvem).toBe(true);
    expect(nublado.frases[0].d).toBe("2 quebras no caminho");
    const dias = new Set(["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"].map((d) => previsaoDoDia("rock", d, { tacada: false, quebras: 0 }).frases[0].t));
    expect(dias.size).toBeGreaterThan(1);
  });
});
