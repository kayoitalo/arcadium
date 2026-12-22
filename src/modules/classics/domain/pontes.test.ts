import { describe, expect, it } from "vitest";
import { classicByKey } from "./catalog";
import { MATERIAS } from "./materias";
import { ganchosDe, PONTES, temPonte } from "./pontes";

const textoDe = (key: string) => { const m = MATERIAS[key]; return [m.abre, ...m.secoes.map((s) => s.texto), ...m.curiosidades].join("\n"); };

describe("as pontes entre os discos", () => {
  it("cada frase está na matéria de onde diz que veio, e cita pelo nome os discos que liga", () => {
    for (const [de, cita, frase] of PONTES) {
      expect(textoDe(de), `${de}: ${frase}`).toContain(frase);
      expect(cita.length, frase).toBeGreaterThan(0);
      expect(cita, frase).not.toContain(de);
      for (const key of cita) {
        const titulo = classicByKey(key)?.title.replace(/\s*\(.*\)$/, "");
        // o quarto do Led Zeppelin saiu sem nome: a frase chama de IV; e o acústico da Legião é só "o Acústico MTV"
        const nome = key === "led-zeppelin-iv" && !frase.includes(titulo!) ? "Led Zeppelin no IV" : key === "legiao-acustico" ? "Acústico MTV" : titulo;
        expect(frase, `${de} > ${key}`).toContain(nome);
      }
    }
  });
  it("cabem na conta, sem par repetido na mesma matéria", () => {
    expect(PONTES.length).toBeLessThanOrEqual(220);
    expect(new Set(PONTES.map(([de, , frase]) => `${de}|${frase}`)).size).toBe(PONTES.length);
  });
  it("nenhum gancho cita um disco que ainda não saiu, nem de passagem", () => {
    // Kid A e OK Computer estão na mesma frase do In Rainbows: sem um deles, ela espera
    expect(ganchosDe("in-rainbows", new Set(["in-rainbows", "kid-a"])).flatMap((g) => g.discos)).not.toContain("ok-computer");
    for (const { key } of PONTES.map(([key]) => ({ key }))) expect(ganchosDe(key, new Set([key]))).toEqual([]);
    for (const [de, cita] of PONTES) {
      const sairam = new Set([de, cita[0]]);
      for (const alvo of sairam) for (const g of ganchosDe(alvo, sairam)) {
        const citados = PONTES.find(([, , frase]) => frase === g.frase)!;
        for (const key of [citados[0], ...citados[1]]) expect(sairam.has(key), g.frase).toBe(true);
      }
    }
  });
  it("puxa dos dois lados, dizendo de qual matéria é a frase, e no máximo dois", () => {
    const sairam = new Set(["kid-a", "ok-computer", "in-rainbows", "the-bends"]);
    expect(ganchosDe("kid-a", sairam)[0]).toMatchObject({ de: "kid-a", discos: ["ok-computer"] });
    expect(ganchosDe("abbey-road", new Set(["abbey-road", "let-it-be"]))[0]).toMatchObject({ de: "abbey-road", discos: ["let-it-be"] });
    expect(ganchosDe("let-it-be", new Set(["abbey-road", "let-it-be"]))[0]).toMatchObject({ de: "abbey-road", discos: ["abbey-road"] });
    for (const key of sairam) expect(ganchosDe(key, sairam).length).toBeLessThanOrEqual(2);
    expect(temPonte("let-it-be", "abbey-road") && temPonte("abbey-road", "let-it-be")).toBe(true);
  });
});
