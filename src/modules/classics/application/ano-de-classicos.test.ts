import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ dias: [] as any[], reviews: [] as any[], favoritas: [] as any[], voltas: [] as any[], antes: {} as Record<string, number> }));
const ate = (rows: any[], where: any) => rows.filter((row) => row.createdAt <= where.createdAt.lte);
vi.mock("@/lib/db/prisma", () => ({ prisma: {
  classicDay: { findMany: async ({ where }: any) => db.dias.filter((row) => row.dayKey <= where.dayKey.lte) },
  classicReview: { findMany: async ({ where }: any) => ate(db.reviews, where) },
  classicFavorita: { findMany: async ({ where }: any) => ate(db.favoritas, where) },
  classicVolta: { findMany: async () => db.voltas },
  listeningEvent: { count: async ({ where }: any) => db.antes[where.rawArtistName.contains] ?? 0 },
} }));
import { CLASSICS } from "../domain/catalog";
import { anoDeClassicos } from "./ano-de-classicos";

const [a, b, c] = CLASSICS.filter((album, i, todos) => !/vários/i.test(album.artist) && todos.findIndex((outro) => outro.artist === album.artist) === i);
const cedo = new Date("2026-01-01T00:00:00Z");
const dia = (dayKey: string, album: typeof a, ouvidas: number[] = [], extra = {}) => ({ id: `${dayKey}|${album.key}`, dayKey, slot: 0, timezone: "UTC", albumKey: album.key, devolvido: false, createdAt: cedo,
  edition: { artworkUrl: null, artistName: album.artist, tracks: ["Um", "Dois", "Três"].map((name) => ({ name, durationSec: 100 })) },
  result: { heard: ouvidas.length, total: 3, complete: ouvidas.length === 3, ouvidas }, ...extra });
const volta = (album: typeof a, ...quando: Array<[number, string]>) => ({ albumKey: album.key, ouvidas: quando.map(([i, at]) => ({ i, at: Date.parse(at) / 1000 })) });
const agora = new Date("2026-12-28T12:00:00Z");
beforeEach(() => Object.assign(db, { dias: [], reviews: [], favoritas: [], voltas: [], antes: {} }));

describe("o ano dos clássicos", () => {
  it("sem edição no ano, não há o que contar", async () => {
    db.dias = [dia("2025-12-10", a, [0, 1, 2])];
    expect(await anoDeClassicos("dono", 2026, "UTC", agora)).toBeNull();
  });

  it("conta o disco inteiro no dia dele ou completado depois, e o do mês é o mais amado", async () => {
    db.dias = [dia("2026-11-10", a, [0, 1, 2]), dia("2026-11-11", b, [0, 1]), dia("2026-12-02", c, [0])];
    db.voltas = [volta(b, [2, "2026-12-05T10:00:00Z"])];
    db.reviews = [{ albumKey: a.key, rating: 3, createdAt: cedo }, { albumKey: b.key, rating: 5, createdAt: cedo }];
    db.favoritas = [{ albumKey: b.key, createdAt: cedo }];
    const ano = (await anoDeClassicos("dono", 2026, "UTC", agora))!;
    expect(ano).toMatchObject({ sairam: 3, inteiros: 2, favoritas: 1, cinco: [{ title: b.title }] });
    expect(ano.meses).toEqual([expect.objectContaining({ month: 11, sairam: 2, inteiros: 2, cinco: 1, ficou: expect.objectContaining({ title: b.title }) }), expect.objectContaining({ month: 12, inteiros: 0 })]);
  });

  it("o disco que saiu duas vezes é um só", async () => {
    db.dias = [dia("2026-11-10", a, [0, 1, 2], { devolvido: true }), dia("2026-12-10", a, [0])];
    expect(await anoDeClassicos("dono", 2026, "UTC", agora)).toMatchObject({ sairam: 1, inteiros: 1 });
  });

  it("a volta improvável é de quem quase não tocava antes, em dois dias ou mais", async () => {
    db.dias = [dia("2026-11-10", a, [0]), dia("2026-11-11", b, [0]), dia("2026-11-12", c, [0])];
    const dias = (n: number): Array<[number, string]> => Array.from({ length: n }, (_, i) => [0, `2026-12-${10 + i}T10:00:00Z`]);
    db.voltas = [volta(a, ...dias(5)), volta(b, ...dias(3)), volta(c, ...dias(1))];
    db.antes = { [a.artist]: 40, [b.artist]: 2 };
    expect((await anoDeClassicos("dono", 2026, "UTC", agora))!.volta).toMatchObject({ title: b.title, dias: 3, antes: 2 });
  });

  it("pra quem lê horas atrás, o placar, a nota e a volta de depois não aparecem", async () => {
    db.dias = [dia("2026-12-27", a, [0, 1, 2]), dia("2026-12-20", b, [0, 1])];
    db.voltas = [volta(b, [2, "2026-12-27T20:00:00Z"])];
    db.reviews = [{ albumKey: a.key, rating: 5, createdAt: new Date("2026-12-27T20:00:00Z") }];
    expect(await anoDeClassicos("dono", 2026, "UTC", new Date("2026-12-27T15:00:00Z"))).toMatchObject({ sairam: 2, inteiros: 0, cinco: [] });
  });
});
