import { describe, expect, it } from "vitest";
import { acharVoltas, juntarVoltas, lerVoltas, resumoVoltas, MAX_VOLTAS } from "./voltas";
import { chaveDoDia } from "./calendar";

const faixas = [{ name: "Speak to Me", durationSec: 70 }, { name: "Breathe", durationSec: 160 }, { name: "Time", durationSec: 400 }];
const disco = { albumKey: "dark-side", tracks: faixas, artists: ["Pink Floyd"], depoisDe: 1_000_000 };

describe("as voltas a um disco que já passou", () => {
  it("só conta o que tocou depois do dia do disco, e só faixa dele", () => {
    const achadas = acharVoltas([disco], [
      { artist: "Pink Floyd", track: "Time", at: 999_000 }, // no dia do disco: é do dia, não volta
      { artist: "Pink Floyd", track: "Breathe", at: 1_000_100 },
      { artist: "Pink Floyd", track: "Money", at: 1_000_200 }, // não é deste disco
      { artist: "Outro", track: "Time", at: 1_000_300 },
    ]);
    expect(achadas.get("dark-side")).toEqual([{ i: 1, at: 1_000_100 }]);
  });
  it("juntar não repete a mesma tocada e guarda no máximo as mais novas", () => {
    expect(juntarVoltas([{ i: 0, at: 100 }], [{ i: 0, at: 130 }, { i: 1, at: 200 }])).toEqual([{ i: 0, at: 100 }, { i: 1, at: 200 }]);
    const muitas = Array.from({ length: MAX_VOLTAS + 5 }, (_, k) => ({ i: 0, at: k * 1000 }));
    const guardadas = juntarVoltas([], muitas);
    expect(guardadas).toHaveLength(MAX_VOLTAS);
    expect(guardadas[0].at).toBe(5000);
  });
  it("lê só o que é tocada", () => {
    expect(lerVoltas([{ i: 1, at: 5 }, { i: "x", at: 1 }, null, 3])).toEqual([{ i: 1, at: 5 }]);
    expect(lerVoltas(null)).toEqual([]);
  });
  it("o resumo conta os dias, as vezes inteiro (todas as faixas no mesmo dia, no fuso da conta) e a última", () => {
    const sp = chaveDoDia("America/Sao_Paulo");
    // 01h UTC do dia 6 ainda é dia 5 em São Paulo: as três faixas ficam no mesmo dia
    const em = (iso: string) => Date.parse(iso) / 1000;
    const voltas = [{ i: 0, at: em("2026-12-05T22:00:00Z") }, { i: 1, at: em("2026-12-05T23:00:00Z") }, { i: 2, at: em("2026-12-06T01:00:00Z") }, { i: 2, at: em("2026-12-09T15:00:00Z") }];
    expect(resumoVoltas(voltas, 3, sp)).toEqual({ dias: 2, inteiras: 1, faixas: 4, ultima: "2026-12-09" });
    expect(resumoVoltas([], 3, sp)).toBeNull();
  });
});
