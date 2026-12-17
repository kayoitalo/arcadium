import { describe, expect, it } from "vitest";
import { EDICOES_DA_BUSCA } from "./edicoes-originais.busca";
import { EDICOES_ORIGINAIS, edicaoOriginal, seloDoLado } from "./edicoes-originais";
import { classicByKey } from "./catalog";

describe("as edições originais", () => {
  it("cada disco existe no catálogo e toda imagem vem do Cover Art Archive por https, que o /api/cover aceita", () => {
    for (const [key, ed] of Object.entries({ ...EDICOES_DA_BUSCA, ...EDICOES_ORIGINAIS })) {
      expect(classicByKey(key), key).not.toBeNull();
      for (const url of [ed.frente, ed.verso, ed.dentro, ed.dentroDir, ...(ed.selos ?? [])].filter(Boolean)) expect(url, key).toMatch(/^https:\/\/coverartarchive\.org\/release\/[0-9a-f-]{36}\//);
    }
  });
  it("a revisada à mão passa por cima da busca", () => {
    expect(edicaoOriginal("dark-side")?.edicao).toContain("Harvest SHVL 804");
    expect(edicaoOriginal("nao-existe")).toBeNull();
  });
  it("o selo troca do lado A pro B na metade do disco", () => {
    const ed = edicaoOriginal("dark-side");
    expect(seloDoLado(ed, 0, 10)).toBe(ed?.selos?.[0]);
    expect(seloDoLado(ed, 4, 10)).toBe(ed?.selos?.[0]);
    expect(seloDoLado(ed, 5, 10)).toBe(ed?.selos?.[1]);
    expect(seloDoLado(null, 5, 10)).toBeNull();
  });
});
