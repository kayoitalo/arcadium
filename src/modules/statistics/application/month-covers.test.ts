import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ user: vi.fn(), sql: vi.fn(), dias: [] as any[], plays: [] as any[], reviews: [] as any[] }));
vi.mock("@/lib/db/prisma", () => ({ prisma: { user: { findUnique: mocks.user }, $queryRaw: mocks.sql,
  classicDay: { findMany: async ({ where }: any) => mocks.dias.filter((row) => row.dayKey <= where.dayKey.lte) },
  classicReview: { findMany: async ({ where }: any) => mocks.reviews.filter((row) => row.createdAt <= where.createdAt.lte) },
  listeningEvent: { findFirst: async () => ({ playedAt: new Date("2025-04-02T12:00:00Z") }),
    findMany: async ({ where }: any) => mocks.plays.filter((play) => play.playedAt >= where.playedAt.gte && play.playedAt <= where.playedAt.lte) } } }));

import { CLASSICS } from "@/modules/classics/domain/catalog";
import { mancheteDoDia } from "@/modules/classics/domain/dia-de-escuta";
import { localDay, localDayBounds, monthGrid, type MonthDay } from "@/modules/statistics/domain/month-calendar";
import { loadMonthCovers } from "./month-covers";

const entry = (day: string, plays: number): MonthDay => ({ day, plays, album: "Disco", artist: "Artista", coverUrl: null, classicos: [], escuta: null });

describe("o mês em capas", () => {
  it("delimits a calendar day in the listener's timezone, not in UTC", () => {
    const bounds = localDayBounds("2026-11-07", "America/Sao_Paulo")!;
    expect(bounds.start.toISOString()).toBe("2026-11-07T03:00:00.000Z");
    expect(bounds.end.toISOString()).toBe("2026-11-08T03:00:00.000Z");
    expect(localDay(new Date("2026-11-08T02:30:00Z"), "America/Sao_Paulo")).toBe("2026-11-07");
  });

  it("keeps a day 23 or 25 hours long across a clock change", () => {
    const spring = localDayBounds("2026-03-29", "Europe/Lisbon")!;
    expect((spring.end.getTime() - spring.start.getTime()) / 3_600_000).toBe(23);
    const autumn = localDayBounds("2026-10-25", "Europe/Lisbon")!;
    expect((autumn.end.getTime() - autumn.start.getTime()) / 3_600_000).toBe(25);
  });

  it("refuses days that do not exist", () => {
    expect(localDayBounds("2026-02-30", "America/Sao_Paulo")).toBeNull();
    expect(localDayBounds("07/11/2026", "America/Sao_Paulo")).toBeNull();
    expect(localDayBounds("2026-11-07; DROP", "America/Sao_Paulo")).toBeNull();
  });

  it("lays the month out from Sunday, leaving gaps before day 1 and marking what has not happened yet", () => {
    // novembro de 2026 começa num domingo; outubro, numa quinta
    expect(monthGrid("2026-11", "2026-11-12", [])[0]).toMatchObject({ number: 1 });
    const october = monthGrid("2026-10", "2026-10-03", [entry("2026-10-02", 9)]);
    expect(october.slice(0, 4).every((cell) => cell.day === null)).toBe(true);
    expect(october[4]).toMatchObject({ number: 1, future: false, entry: null });
    expect(october[5].entry?.plays).toBe(9);
    expect(october[7].future).toBe(true);
    expect(october).toHaveLength(4 + 31);
  });

  it("reads only the owner's current local month and falls back from an invalid timezone", async () => {
    mocks.user.mockResolvedValue({ timezone: "nowhere/invalid" });
    mocks.sql.mockResolvedValue([{ day: "2026-10-31", plays: 4, album: null, artist: null, coverUrl: null }, { day: "2026-11-01", plays: 12, album: "Disco", artist: "Artista", coverUrl: "https://coverartarchive.org/x" }]);
    const data = await loadMonthCovers("owner", new Date("2026-11-12T15:00:00Z"));
    expect(data).toMatchObject({ month: "2026-11", today: "2026-11-12", timezone: "America/Sao_Paulo", first: "2025-04" });
    expect(data.days.map((day) => day.day)).toEqual(["2026-11-01"]);
    const call = mocks.sql.mock.calls[0];
    expect(call).toContain("owner");
    expect(call).toContainEqual(new Date("2026-11-01T03:00:00.000Z"));
  });

  it("abre um mês que passou até o último instante dele, e o que não chegou vira o de agora", async () => {
    mocks.user.mockResolvedValue({ timezone: "America/Sao_Paulo" });
    mocks.sql.mockReset().mockResolvedValue([]);
    const agora = new Date("2026-11-12T15:00:00Z");
    expect((await loadMonthCovers("owner", agora, "2026-02")).month).toBe("2026-02");
    expect(mocks.sql.mock.calls[0]).toContainEqual(new Date("2026-02-01T03:00:00.000Z"));
    expect(mocks.sql.mock.calls[0]).toContainEqual(new Date("2026-03-01T02:59:59.999Z"));
    expect((await loadMonthCovers("owner", agora, "2027-01")).month).toBe("2026-11");
  });

  describe("com o Clássico dentro", () => {
    const [disco, outro] = CLASSICS.filter((album) => !/vários/i.test(album.artist));
    const faixas = ["Alvorada", "Travessia", "Cais"];
    const dia = (dayKey: string, album = disco, extra = {}) => ({ dayKey, slot: 0, timezone: "UTC", albumKey: album.key, result: null, createdAt: new Date(`${dayKey}T00:00:00Z`),
      edition: { collectionId: "1", albumName: album.title, artistName: album.artist, artworkUrl: "https://capa.invalid/a.jpg", sourceUrl: null, tracks: faixas.map((name) => ({ name, durationSec: 200 })) }, ...extra });
    const toca = (at: string, rawTrackName: string, rawArtistName = disco.artist) => ({ playedAt: new Date(at), rawTrackName, rawArtistName });
    const abre = async (agora: string) => {
      mocks.user.mockResolvedValue({ timezone: "UTC" });
      const porDia = new Map<string, number>();
      for (const { playedAt } of mocks.plays) if (playedAt <= new Date(agora)) porDia.set(playedAt.toISOString().slice(0, 10), (porDia.get(playedAt.toISOString().slice(0, 10)) ?? 0) + 1);
      mocks.sql.mockReset().mockResolvedValue([...porDia].map(([day, plays]) => ({ day, plays, album: "Outro", artist: "Alguém", coverUrl: null })));
      const data = await loadMonthCovers("owner", new Date(agora));
      return (day: string) => data.days.find((row) => row.day === day);
    };

    it("separa cada dia em do dia, volta e livre, e o dia sem nenhuma audição ainda tem o disco dele", async () => {
      mocks.dias = [dia("2026-12-10"), dia("2026-12-11", outro)];
      mocks.reviews = [{ albumKey: disco.key, rating: 4, createdAt: new Date("2026-12-10T20:00:00Z") }];
      mocks.plays = [...faixas.map((faixa, i) => toca(`2026-12-10T10:0${i}:00Z`, faixa)), toca("2026-12-10T12:00:00Z", "Solta", "Zé Ninguém"),
        toca("2026-12-12T10:00:00Z", "Cais"), toca("2026-12-12T10:05:00Z", "Solta", "Zé Ninguém")];
      const em = await abre("2026-12-13T12:00:00Z");
      expect(em("2026-12-10")).toMatchObject({ plays: 4, escuta: { doDia: 3, volta: 0, livre: 1, solto: { nome: "Zé Ninguém", plays: 1 } }, classicos: [{ title: disco.title, inteiro: true, ouvidas: 3, total: 3, aberto: false, nota: 4 }] });
      expect(em("2026-12-11")).toMatchObject({ plays: 0, classicos: [{ title: outro.title, inteiro: false, ouvidas: 0 }], escuta: null });
      expect(em("2026-12-12")).toMatchObject({ escuta: { doDia: 0, volta: 1, livre: 1 }, classicos: [] });
    });

    it("pra quem lê horas atrás, não conta o placar de um dia que ainda não tinha acabado", async () => {
      mocks.dias = [dia("2026-12-10", disco, { result: { heard: 3, total: 3, complete: true } }), dia("2026-12-11", outro)];
      mocks.reviews = [{ albumKey: disco.key, rating: 5, createdAt: new Date("2026-12-10T20:00:00Z") }];
      mocks.plays = [toca("2026-12-10T10:00:00Z", "Alvorada"), toca("2026-12-10T19:00:00Z", "Cais")];
      const em = await abre("2026-12-10T18:00:00Z");
      expect(em("2026-12-10")).toMatchObject({ plays: 1, classicos: [{ inteiro: false, ouvidas: 1, aberto: true, nota: null }] });
      expect(em("2026-12-11")).toBeUndefined();
    });

    it("a manchete fala do disco, a não ser que outro nome tenha tocado mais", () => {
      const d = { dayKey: "2026-12-10", slot: 0, title: "Clube", artist: "A", coverUrl: null, ouvidas: 3, total: 3, inteiro: true, aberto: false, nota: null };
      const escuta = { doDia: 3, volta: 0, livre: 9, solto: { nome: "Zé", plays: 2 } };
      expect(mancheteDoDia(10, escuta, d, null, 12)).toBe("No dia 10, Clube foi até o fim.");
      expect(mancheteDoDia(10, { ...escuta, solto: { nome: "Zé", plays: 4 } }, d, null, 12)).toBe("No dia 10, Zé tocou mais que o disco.");
      expect(mancheteDoDia(10, null, { ...d, inteiro: false, ouvidas: 1 }, null, 1)).toBe("No dia 10, Clube ficou no meio.");
      expect(mancheteDoDia(10, null, { ...d, inteiro: false, ouvidas: 0, aberto: true }, null, 0)).toBe("No dia 10, Clube tá na banca.");
      expect(mancheteDoDia(3, null, null, "Clube", 8)).toBe("No dia 3, o que mais tocou foi Clube.");
      expect(mancheteDoDia(3, null, null, null, 1)).toBe("No dia 3, foi 1 audição.");
    });
  });
});
