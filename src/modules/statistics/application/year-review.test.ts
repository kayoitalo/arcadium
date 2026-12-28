import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), sql: vi.fn() }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { user: { findUnique: mocks.user }, $queryRaw: mocks.sql,
  $transaction: (queries: Promise<unknown>[], options: unknown) => { expect(options).toEqual({ isolationLevel: "RepeatableRead" }); return Promise.all(queries); } } }));

const classicos = vi.hoisted(() => vi.fn(async (): Promise<any> => null));
vi.mock("@/modules/classics/application/ano-de-classicos", () => ({ anoDeClassicos: classicos }));
import { loadYearReview } from "./year-review";

describe("teu ano, medido no banco", () => {
  it("reads only the owner's current local year and picks the next newcomer when the year's top name is new too", async () => {
    mocks.user.mockResolvedValue({ timezone: "America/Sao_Paulo" });
    mocks.sql
      .mockResolvedValueOnce([{ year: 2026 }, { year: 2025 }])
      .mockResolvedValueOnce([{ plays: 40, artists: 3 }])
      .mockResolvedValueOnce([{ name: "Milton", plays: 22 }])
      .mockResolvedValueOnce([{ name: "Milton", plays: 22, month: 6 }, { name: "Chico", plays: 8, month: 10 }])
      .mockResolvedValueOnce([{ hour: 19, plays: 12 }])
      .mockResolvedValueOnce([{ month: 10, plays: 13 }])
      .mockResolvedValueOnce([{ name: "Clube", artist: "Milton", plays: 22, months: 4, coverUrl: null }])
      .mockResolvedValueOnce([{ month: 10, name: "Clube", artist: "Milton", plays: 9, coverUrl: "https://capa" }]);
    const review = await loadYearReview("owner", new Date("2026-11-12T15:00:00Z"));
    expect(review).toMatchObject({ year: 2026, ongoing: true });
    expect(review.chapters.map((chapter) => chapter.id)).toEqual(["frase", "chegou", "hora", "mes", "disco"]);
    expect(review.chapters[1].headline).toContain("Chico");
    // as horas e os meses inteiros desenham o relógio e a régua; a fita traz o disco de cada mês até agora
    expect(review.chapters[2].proof).toMatchObject({ kind: "hour", hour: 19 });
    expect((review.chapters[2].proof as { hours: number[] }).hours).toHaveLength(24);
    expect(review.chapters[3].proof).toMatchObject({ kind: "months", month: 10, value: 13 });
    expect(review.chapters[1].month).toBe(10);
    expect(review.months).toHaveLength(11);
    expect(review.months[9]).toEqual({ month: 10, plays: 13, album: { name: "Clube", artist: "Milton", coverUrl: "https://capa" } });
    expect(review.months[0].album).toBeNull();
    // o ano começa à meia-noite de 1º de janeiro no fuso de quem ouve, e vai só até agora
    for (const call of mocks.sql.mock.calls) expect(call).toContain("owner");
    expect(mocks.sql.mock.calls[1]).toContainEqual(new Date("2026-01-01T03:00:00.000Z"));
    expect(mocks.sql.mock.calls[1]).toContainEqual(new Date("2026-11-12T15:00:00Z"));
  });

  const reviewWith = async (years: number[], now: string, asked?: number) => {
    mocks.user.mockResolvedValue({ timezone: "America/Sao_Paulo" });
    mocks.sql.mockReset().mockResolvedValue([]).mockResolvedValueOnce(years.map((year) => ({ year })));
    return loadYearReview("owner", new Date(now), asked);
  };

  it("keeps a closed year: January opens on it, and any year with plays can be asked for", async () => {
    // 1h da manhã de 1º de janeiro em UTC ainda é dezembro pra quem ouve
    expect(await reviewWith([2026, 2025], "2027-01-01T01:00:00Z")).toMatchObject({ year: 2026, ongoing: true });
    expect(await reviewWith([2027, 2026, 2025], "2027-01-10T15:00:00Z")).toMatchObject({ year: 2026, ongoing: false, years: [2027, 2026, 2025] });
    expect((await reviewWith([2027, 2026], "2027-02-01T15:00:00Z")).year).toBe(2027);
    expect(await reviewWith([2027, 2026, 2025], "2027-01-10T15:00:00Z", 2027)).toMatchObject({ year: 2027, ongoing: true });
    const closed = await reviewWith([2027, 2026, 2025], "2027-03-10T15:00:00Z", 2025);
    expect(closed).toMatchObject({ year: 2025, ongoing: false });
    expect(closed.months).toHaveLength(12);
    // a corrida de um ano fechado vai de janeiro a dezembro dele
    expect(mocks.sql.mock.calls.at(-1)).toContainEqual(new Date("2025-01-01T03:00:00.000Z"));
    // ano sem escuta não abre: cai no da vez
    expect((await reviewWith([2026], "2026-11-12T15:00:00Z", 1999)).year).toBe(2026);
  });

  it("abre o corredor com o clássico que ficou no mês dele e, nos outros, o disco que mais tocou", async () => {
    mocks.user.mockResolvedValue({ timezone: "America/Sao_Paulo" });
    mocks.sql.mockReset().mockResolvedValue([])
      .mockResolvedValueOnce([{ year: 2026 }]).mockResolvedValueOnce([{ plays: 40, artists: 3 }]).mockResolvedValueOnce([{ name: "Milton", plays: 22 }])
      .mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([{ month: 10, plays: 13 }, { month: 11, plays: 27 }]).mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ month: 10, name: "Clube", artist: "Milton", plays: 9, coverUrl: "https://capa" }, { month: 11, name: "Outro", artist: "X", plays: 9, coverUrl: null }]);
    classicos.mockResolvedValueOnce({ sairam: 5, inteiros: 4, favoritas: 0, cinco: [], volta: null, meses: [{ month: 11, sairam: 5, inteiros: 4, cinco: 1, ficou: { title: "Dummy", artist: "Portishead", coverUrl: null } }] });
    const { chapters } = await loadYearReview("owner", new Date("2026-11-12T15:00:00Z"));
    expect(chapters[0].proof).toEqual({ kind: "corridor", doors: [
      { month: 10, plays: 13, title: "Clube", artist: "Milton", coverUrl: "https://capa", classics: null },
      { month: 11, plays: 27, title: "Dummy", artist: "Portishead", coverUrl: null, classics: { inteiros: 4, sairam: 5, cinco: 1 } }] });
    expect(chapters.at(-1)!.id).toBe("classicos");
  });

  it("has no chapters for a year without plays", async () => {
    mocks.user.mockResolvedValue(null);
    mocks.sql.mockReset().mockResolvedValue([]);
    expect((await loadYearReview("owner", new Date("2026-11-12T15:00:00Z"))).chapters).toEqual([]);
  });
});
