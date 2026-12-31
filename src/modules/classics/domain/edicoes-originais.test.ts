import { describe, expect, it } from "vitest";
import { EDICOES_DA_BUSCA } from "./edicoes-originais.busca";
import { EDICOES_ORIGINAIS, edicaoOriginal, seloDoLado } from "./edicoes-originais";
import { classicByKey } from "./catalog";

describe("as edições originais", () => {
  it("cada disco existe no catálogo e toda imagem vem do Cover Art Archive por https, que o /api/cover aceita", () => {
    for (const [key, ed] of Object.entries({ ...EDICOES_DA_BUSCA, ...EDICOES_ORIGINAIS })) {
      expect(classicByKey(key), key).not.toBeNull();
      if (!ed) continue;
      for (const url of [ed.frente, ed.verso, ed.dentro, ed.dentroDir, ...(ed.selos ?? [])].filter(Boolean)) expect(url, key).toMatch(/^https:\/\/coverartarchive\.org\/release\/[0-9a-f-]{36}\//);
    }
  });
  it("a revisada à mão passa por cima da busca", () => {
    expect(edicaoOriginal("dark-side")?.edicao).toContain("Harvest SHVL 804");
    expect(edicaoOriginal("nao-existe")).toBeNull();
  });
  it("onde a busca trouxe outro disco, vale o conferido; sem imagem do certo, nenhuma", () => {
    expect(edicaoOriginal("getz-gilberto")?.edicao).toContain("V6-8545");
    expect(edicaoOriginal("fat-of-the-land")?.edicao).toContain("1997");
    expect(edicaoOriginal("sign-o-the-times")?.edicao).toContain("1987");
    expect(edicaoOriginal("nx-zero")?.edicao).toContain("2006");
    for (const key of ["lado-b", "funk-brasil"]) { expect(EDICOES_DA_BUSCA[key], key).toBeDefined(); expect(edicaoOriginal(key), key).toBeNull(); }
  });
  it("o selo troca do lado A pro B na metade do disco", () => {
    const ed = edicaoOriginal("dark-side");
    expect(seloDoLado(ed, 0, 10)).toBe(ed?.selos?.[0]);
    expect(seloDoLado(ed, 4, 10)).toBe(ed?.selos?.[0]);
    expect(seloDoLado(ed, 5, 10)).toBe(ed?.selos?.[1]);
    expect(seloDoLado(null, 5, 10)).toBeNull();
  });

  it("a faixa de papel japonesa e a foto do vinil não viram capa", () => {
    // as prensagens japonesas que ficaram foram vistas uma a uma: a frente é a capa limpa
    const limpas = ["angels-cry", "holy-land", "led-zeppelin-ii", "long-season", "mala-in-cuba", "visions"];
    expect(Object.keys(EDICOES_DA_BUSCA).filter((key) => edicaoOriginal(key)?.edicao.includes("Japão")).sort()).toEqual(limpas);
    expect(edicaoOriginal("off-the-wall")?.edicao).toContain("Reino Unido");
    const wu = edicaoOriginal("36-chambers");
    expect(wu?.selos).not.toContain(wu?.frente);
    expect(wu?.verso).toBeNull();
  });
});
