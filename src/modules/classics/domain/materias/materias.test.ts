import { describe, expect, it } from "vitest";
import { classicByKey } from "../catalog";
import { MATERIAS, faixaDe, materiaDoDisco } from ".";
import { MATERIA_LIMITES as L } from "./tipo";

describe("as matérias escritas à mão", () => {
  for (const [key, materia] of Object.entries(MATERIAS)) {
    it(`${key}: aponta pra um disco da estante e cabe na página`, () => {
      const album = classicByKey(key);
      expect(album, key).not.toBeNull();
      expect(materia.abre.length).toBeLessThanOrEqual(L.abre);
      // a de estreia cabe em duas linhas; a da tacada sai em corpo gigante, então é curtinha; uma parte grifada em cada
      expect(materia.manchetes.estreia.length, materia.manchetes.estreia).toBeLessThanOrEqual(L.estreia);
      expect(materia.manchetes.tacada.length, materia.manchetes.tacada).toBeLessThanOrEqual(L.tacada);
      for (const h of [materia.manchetes.estreia, materia.manchetes.tacada]) expect(h.split("*").length, h).toBe(3);
      expect(materia.secoes.length).toBeGreaterThanOrEqual(2);
      expect(materia.secoes.length).toBeLessThanOrEqual(L.secoes);
      for (const secao of materia.secoes) {
        expect(secao.titulo.length).toBeLessThanOrEqual(L.titulo);
        expect(secao.texto.length, secao.titulo).toBeLessThanOrEqual(L.texto);
      }
      expect(materia.curiosidades.length).toBeLessThanOrEqual(L.curiosidades);
      for (const c of materia.curiosidades) expect(c.length, c).toBeLessThanOrEqual(L.curiosidade);
      // três destaques, ou todas as faixas quando o disco tem menos de três
      expect(materia.tres).toHaveLength(Math.min(3, album!.tracks * (album!.discs ?? 1)));
      for (const t of materia.tres) {
        expect(t.por.length).toBeLessThanOrEqual(L.por);
        expect(t.por).toMatch(/^pel[oa]s? /);
        // a faixa destacada tem nota, e casa com o nome da nota
        expect(faixaDe(t.faixa, Object.keys(materia.notas).map((name) => ({ name }))), t.faixa).toBeGreaterThan(0);
      }
      for (const [faixa, nota] of Object.entries(materia.notas)) expect(nota.length, faixa).toBeLessThanOrEqual(L.nota);
      // duplos contam o disco 2; o número de notas não passa das faixas do disco
      expect(Object.keys(materia.notas).length).toBeLessThanOrEqual(album!.tracks * (album!.discs ?? 1));
    });
  }
});

describe("as faixas pelo nome", () => {
  const sabbath = ["Black Sabbath", "The Wizard", "Behind the Wall of Sleep", "N.I.B.", "Evil Woman, Don't Play Your Games with Me", "Sleeping Village", "Warning"].map((name) => ({ name }));
  it("casa o nome igual, com remaster ou com o subtítulo escrito de outro jeito", () => {
    expect(faixaDe("N.I.B.", sabbath)).toBe(4);
    expect(faixaDe("Black Sabbath", [{ name: "Black Sabbath (2009 Remaster)" }])).toBe(1);
    expect(faixaDe("Acknowledgement", [{ name: "A Love Supreme, Pt. I – Acknowledgement" }, { name: "A Love Supreme, Pt. II – Resolution" }])).toBe(1);
  });
  it("não casa quando o nome serve pra duas faixas", () => {
    expect(faixaDe("Saídas e Bandeiras", [{ name: "Saídas e Bandeiras nº 1" }, { name: "Saídas e Bandeiras nº 2" }])).toBe(0);
  });
  it("a matéria do Black Sabbath sai numerada pela edição do dia", () => {
    const story = materiaDoDisco("black-sabbath", sabbath)!;
    expect(story.notas.map((n) => n.faixa)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(story.tres.map((t) => t.faixa)).toEqual([1, 4, 2]);
    expect(story.curiosidades?.length).toBeGreaterThan(0);
  });
});
