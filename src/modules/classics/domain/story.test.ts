import { describe, expect, it } from "vitest";
import { readStory } from "./story";

const base = { abre: "Abre.", secoes: [{ titulo: "Quem fez", texto: "Texto." }], tres: [], notas: [] };

describe("a matéria do dia", () => {
  it("uma nota comprida demais é cortada, não derruba a matéria inteira", () => {
    const longa = "palavra ".repeat(40).trim();
    const story = readStory({ ...base, notas: [{ faixa: 1, nota: longa }, { faixa: 2, nota: "Curta." }] }, 7);
    expect(story).not.toBeNull();
    expect(story!.notas[0].nota.length).toBeLessThanOrEqual(170);
    expect(story!.notas[0].nota.endsWith("…")).toBe(true);
    expect(story!.notas[1].nota).toBe("Curta.");
  });
  it("seções e destaques a mais ficam de fora; faixa fora do disco também; número em texto vale", () => {
    const secoes = Array.from({ length: 5 }, (_, i) => ({ titulo: `S${i}`, texto: "T." }));
    const story = readStory({ ...base, secoes, tres: [{ faixa: "2", por: "pelo riff" }, { faixa: 9, por: "pela letra" }] }, 7);
    expect(story!.secoes).toHaveLength(3);
    expect(story!.tres).toEqual([{ faixa: 2, por: "pelo riff" }]);
  });
  it("uma linha a mais e ruim, além do limite, não derruba as que ficam", () => {
    const tres = [{ faixa: 1, por: "pelo riff" }, { faixa: 2, por: "pela voz" }, { faixa: 3, por: "pelo baixo" }, { faixa: 4, por: "" }];
    expect(readStory({ ...base, tres }, 7)?.tres).toHaveLength(3);
  });
  it("sem abertura não é matéria", () => {
    expect(readStory({ ...base, abre: "" }, 7)).toBeNull();
  });
});
