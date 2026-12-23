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
  it("o rock puxa pra chuva e tempestade", () => {
    expect(PREVISAO.rock.map((f) => f.c)).toEqual(expect.arrayContaining(["chuva", "tempestade"]));
  });
  it("o disco inteiro na ordem abre o céu, as quebras trazem nuvem, e o dia muda a primeira frase", () => {
    const naOrdem = previsaoDoDia("metal", "2026-12-09", { naOrdem: true, quebras: 0 })[0];
    expect([naOrdem.t, naOrdem.c]).toEqual(["Céu de brigadeiro", "sol"]);
    const nublado = previsaoDoDia("metal", "2026-12-09", { naOrdem: false, quebras: 2 })[0];
    expect([nublado.d, nublado.c]).toEqual(["2 quebras no caminho", "nuvem"]);
    const dias = new Set(["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"].map((d) => previsaoDoDia("rock", d, { naOrdem: false, quebras: 0 })[0].t));
    expect(dias.size).toBeGreaterThan(1);
  });
});
