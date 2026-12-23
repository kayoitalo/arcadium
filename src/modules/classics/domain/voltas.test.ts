import { describe, expect, it } from "vitest";
import { acharVoltas, fechamentos, juntarVoltas, lerVoltas, resumoVoltas, MAX_VOLTAS, type EdicaoSaida } from "./voltas";
import { semanaDe } from "./selecao";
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

describe("o disco que fecha depois do dia dele", () => {
  const diaDe = chaveDoDia("UTC");
  const em = (iso: string) => Date.parse(iso) / 1000;
  const edicao = (over: Partial<EdicaoSaida> = {}): EdicaoSaida => ({ id: "a", albumKey: "dark-side", dayKey: "2026-12-13", ouvidas: [0], total: 3, completo: false, devolvido: false, ...over });
  const voltas = (...lista: Array<[number, string]>) => new Map([["dark-side", lista.map(([i, iso]) => ({ i, at: em(iso) }))]]);

  it("começou no domingo e terminou na segunda: fecha na segunda, na semana nova", () => {
    const fechou = fechamentos([edicao()], voltas([1, "2026-12-14T10:00:00Z"], [2, "2026-12-14T10:05:00Z"], [0, "2026-12-16T10:00:00Z"]), diaDe);
    expect(fechou.get("a")).toEqual({ dia: "2026-12-14", depois: true, conta: true });
    const semana = semanaDe([...fechou.values()].map((f) => f.dia), "2026-12-15");
    expect(semana.inteiros).toBe(1);
    expect(semanaDe([...fechou.values()].map((f) => f.dia), "2026-12-13").inteiros).toBe(0);
  });
  it("faltando faixa, não fechou; reouvir o que já fechou não fecha de novo", () => {
    expect(fechamentos([edicao()], voltas([1, "2026-12-14T10:00:00Z"]), diaDe).size).toBe(0);
    const inteiro = fechamentos([edicao({ completo: true, ouvidas: [0, 1, 2] })], voltas([0, "2026-12-15T10:00:00Z"], [1, "2026-12-15T10:05:00Z"], [2, "2026-12-15T10:09:00Z"]), diaDe);
    expect([...inteiro.values()]).toEqual([{ dia: "2026-12-13", depois: false, conta: true }]);
  });
  it("as voltas valem até o disco sair de novo; daí em diante é a edição nova que conta", () => {
    const saidas = [edicao(), edicao({ id: "b", dayKey: "2026-12-20", ouvidas: [], completo: false })];
    const fechou = fechamentos(saidas, voltas([1, "2026-12-14T10:00:00Z"], [2, "2026-12-21T10:00:00Z"]), diaDe);
    expect(fechou.size).toBe(0);
  });
  it("o disco devolvido que já tinha fechado não soma duas vezes; o que não tinha, soma quando fechar", () => {
    const de = (completo: boolean) => fechamentos([edicao({ completo, devolvido: true }), edicao({ id: "b", dayKey: "2026-12-21", completo: true })], new Map(), diaDe);
    expect(de(true).get("b")?.conta).toBe(false);
    expect(de(false).get("b")?.conta).toBe(true);
  });
});
