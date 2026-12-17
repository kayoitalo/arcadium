import { describe, expect, it } from "vitest";
import { FAVORITA_NOTA_MAX, favoritasDoDisco, limpaNotaFavorita } from "./favoritas";

describe("as faixas favoritas", () => {
  it("a anotação é um bilhete: sem espaço sobrando, vazia vira nada, e cabe no tamanho", () => {
    expect(limpaNotaFavorita("  o baixo  \n\n\n\nentrando  ")).toBe("o baixo\n\nentrando");
    expect(limpaNotaFavorita("   ")).toBeNull();
    expect(limpaNotaFavorita(null)).toBeNull();
    expect(limpaNotaFavorita("x".repeat(400))).toHaveLength(FAVORITA_NOTA_MAX);
  });
  it("vêm na ordem das faixas, e uma faixa que a edição não tem fica de fora", () => {
    expect(favoritasDoDisco([{ faixa: 4, nota: null }, { faixa: 1, nota: "essa" }, { faixa: 9, nota: null }], 6))
      .toEqual([{ i: 1, nota: "essa" }, { i: 4, nota: null }]);
  });
});
