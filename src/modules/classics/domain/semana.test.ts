import { describe, expect, it } from "vitest";
import { daysBetween, diaDaSemana, segundaDa, shiftDay } from "./calendar";
import { CLASSICS, classicByKey, type AlbumGenre } from "./catalog";
import { FIOS, fioCorrendo, fiosDoLeitor, pistaNaRua } from "./fios";
import { domingoDaFita, pickAlbum, proximoDia, proximoDisco, type PickHistory } from "./selecao";
import { dificil, minutosEstimados, pesado } from "./semana";

const disco = (key: string) => classicByKey(key)!;

/** Uma jornada inteira, dia a dia, como a folha faz: `puxa` é a 2ª edição, `falta` é o dia em que ninguém ouviu. */
function jornada({ puxa = () => false, falta = () => false, cadernos = [], antes = 0 }: { puxa?: (dia: string) => boolean; falta?: (dia: string) => boolean; cadernos?: AlbumGenre[]; antes?: number } = {}) {
  const history: PickHistory[] = [];
  let dia = "2026-12-08", anunciado: string | null = null, quebrou = 0;
  for (const album of CLASSICS.slice(0, antes)) { history.push({ albumKey: album.key, dayKey: dia, heard: 5 }); dia = shiftDay(dia, 1); }
  const total = CLASSICS.filter((album) => !cadernos.length || cadernos.includes(album.genre)).length;
  const saiu = new Set(history.map((row) => row.albumKey));
  const genero = () => (history.length ? disco(history[history.length - 1].albumKey).genre : null);
  for (let n = 0; n < 1500 && saiu.size < total; n++, dia = shiftDay(dia, 1)) {
    if (domingoDaFita(history, dia)) continue;
    const album = pickAlbum("mistura", history, genero(), dia, cadernos);
    if (anunciado && anunciado !== album.key) quebrou++;
    history.push({ albumKey: album.key, dayKey: dia, heard: null }); saiu.add(album.key);
    if (puxa(dia) && !falta(dia) && saiu.size < total) {
      const segunda = proximoDisco(history, "mistura", album.genre, dia, cadernos);
      history.push({ albumKey: segunda.key, dayKey: dia, heard: null }); saiu.add(segunda.key);
    }
    anunciado = saiu.size < total ? proximoDisco(history, "mistura", genero(), dia, cadernos).key : null;
    for (const row of history) if (row.dayKey === dia) row.heard = falta(dia) ? 0 : 5;
    // o dia que ninguém ouviu fecha com zero e mexe na repescagem: o anúncio dele não é cobrado
    if (falta(dia)) anunciado = null;
  }
  return { history, saiu, total, quebrou };
}

describe("os fios", () => {
  it("todo disco existe, nenhum está em dois fios, e cada fio tem de dois a quatro", () => {
    const todos = FIOS.flatMap((fio) => fio.discos);
    expect(todos.filter((key) => !classicByKey(key))).toEqual([]);
    expect(new Set(todos).size).toBe(todos.length);
    for (const fio of FIOS) { expect(fio.discos.length).toBeGreaterThanOrEqual(2); expect(fio.discos.length).toBeLessThanOrEqual(4); }
  });
  it("a pista não dá nome: nem disco, nem artista, nem o segredo", () => {
    for (const fio of FIOS) for (const nome of [fio.segredo, ...fio.discos.flatMap((key) => [disco(key).title, disco(key).artist])]) expect(` ${fio.pista.toLowerCase()} `, fio.segredo).not.toContain(` ${nome.toLowerCase()} `);
  });
  it("com os cadernos do leitor, só vai o fio que cabe inteiro", () => {
    const fios = fiosDoLeitor(["rock", "soul"]);
    expect(fios.length).toBeLessThan(FIOS.length);
    for (const fio of fios) for (const key of fio.discos) expect(["rock", "soul"]).toContain(disco(key).genre);
  });
  it("corre enquanto falta disco, e esfria se parou há mais de uma semana", () => {
    const fios = fiosDoLeitor(), [fio] = fios;
    const saidas = new Map([[fio.discos[0], "2026-12-07"]]);
    expect(fioCorrendo(fios, saidas, "2026-12-09")).toMatchObject({ fio: { id: fio.id }, faltam: fio.discos.slice(1) });
    expect(fioCorrendo(fios, saidas, "2026-12-17")).toBeNull();
    expect(fioCorrendo(fios, new Map(fio.discos.map((key) => [key, "2026-12-07"])), "2026-12-09")).toBeNull();
  });
  it("a pista nunca sai no dia em que o fio abre, e em no máximo dois dias está na folha", () => {
    for (const fio of fiosDoLeitor()) {
      const saidas = new Map([[fio.discos[0], "2026-12-07"]]);
      expect(pistaNaRua(fio, saidas, "2026-12-07")).toBe(false);
      expect(pistaNaRua(fio, saidas, "2026-12-09")).toBe(true);
    }
    const esperam = fiosDoLeitor().filter((fio) => !pistaNaRua(fio, new Map([[fio.discos[0], "2026-12-07"]]), "2026-12-08"));
    expect(esperam.length).toBeGreaterThan(10);
  });
});

describe("a semana", () => {
  const { history, saiu, total, quebrou } = jornada({ antes: 14 });
  const novos = history.slice(14);
  it("todos os discos saem uma vez, nenhum no domingo, e a folha sempre anuncia o que sai", () => {
    expect(saiu.size).toBe(total);
    expect(history).toHaveLength(total);
    expect(novos.filter((row) => diaDaSemana(row.dayKey) === 0)).toEqual([]);
    expect(quebrou).toBe(0);
  });
  it("cada fio cabe na mesma semana, de segunda a sexta", () => {
    const dia = new Map(history.map((row) => [row.albumKey, row.dayKey]));
    const partidos = FIOS.filter((fio) => new Set(fio.discos.map((key) => segundaDa(dia.get(key)!))).size > 1);
    expect(partidos.length).toBeLessThanOrEqual(1);
    // na última semana da estante, sem soltos sobrando, o sábado pega o que restou
    const ultima = segundaDa(history[history.length - 1].dayKey);
    expect(FIOS.flatMap((fio) => fio.discos).filter((key) => segundaDa(dia.get(key)!) !== ultima && diaDaSemana(dia.get(key)!) === 6)).toEqual([]);
  });
  it("o sábado é leve quase sempre, e os pesados e difíceis não se juntam", () => {
    const sabados = novos.filter((row) => diaDaSemana(row.dayKey) === 6).map((row) => minutosEstimados(disco(row.albumKey)));
    expect(sabados.filter((minutos) => minutos > 45).length / sabados.length).toBeLessThan(0.25);
    const pares = novos.slice(1).map((row, i) => [disco(novos[i].albumKey), disco(row.albumKey)]);
    expect(pares.filter(([x, y]) => (pesado(x) && pesado(y)) || (dificil(x) && dificil(y))).length / pares.length).toBeLessThan(0.03);
  });
  it("nenhum caderno acaba cedo: os dez aparecem em cada quarto da jornada", () => {
    const quarto = Math.floor(novos.length / 4);
    for (let i = 0; i < 4; i++) expect(new Set(novos.slice(i * quarto, (i + 1) * quarto).map((row) => disco(row.albumKey).genre)).size).toBe(10);
  });
  it("puxando a 2ª edição e perdendo sábados, os fios continuam fechando em uma semana", () => {
    const outra = jornada({ antes: 14, puxa: (dia) => [2, 4].includes(diaDaSemana(dia)), falta: (dia) => diaDaSemana(dia) === 6 && Number(dia.slice(8)) % 2 === 0 });
    expect(outra.saiu.size).toBe(outra.total);
    expect(outra.quebrou).toBe(0);
    const primeira = new Map<string, string>();
    for (const row of outra.history) if (!primeira.has(row.albumKey)) primeira.set(row.albumKey, row.dayKey);
    const longos = FIOS.filter((fio) => { const dias = fio.discos.map((key) => primeira.get(key)!).sort(); return daysBetween(dias[0], dias[dias.length - 1]) > 7; });
    expect(longos.length).toBeLessThanOrEqual(3);
  });
  it("quem topa um caderno só também chega ao fim", () => {
    const jazz = jornada({ cadernos: ["jazz"] });
    expect(jazz.saiu.size).toBe(jazz.total);
  });
});

describe("o domingo", () => {
  it("é da fita quando saiu disco na semana; quem chega ou volta num domingo ganha disco", () => {
    expect(domingoDaFita([{ dayKey: "2026-12-19" }], "2026-12-20")).toBe(true);
    expect(domingoDaFita([{ dayKey: "2026-12-14" }], "2026-12-20")).toBe(true);
    expect(domingoDaFita([{ dayKey: "2026-12-13" }], "2026-12-20")).toBe(false);
    expect(domingoDaFita([], "2026-12-20")).toBe(false);
    expect(domingoDaFita([{ dayKey: "2026-12-19" }], "2026-12-21")).toBe(false);
  });
  it("no sábado, o próximo disco é o de segunda", () => {
    expect(proximoDia([{ dayKey: "2026-12-19" }], "2026-12-19")).toBe("2026-12-21");
    expect(proximoDia([{ dayKey: "2026-12-18" }], "2026-12-18")).toBe("2026-12-19");
  });
});
