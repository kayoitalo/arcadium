import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  classicDay: { findMany: vi.fn() }, classicReview: { findMany: vi.fn() }, classicFavorita: { findMany: vi.fn() }, collectionEntry: { findMany: vi.fn() },
}));
vi.mock("@/lib/db/prisma", () => ({ prisma: db }));

import { portaDoLeitor, portasDoDia } from "./portas";

const agora = new Date("2026-12-28T15:00:00Z");
const saiu = (albumKey: string, dayKey: string) => ({ albumKey, dayKey, slot: 0, timezone: "America/Sao_Paulo",
  edition: { collectionId: "1", albumName: albumKey, artistName: "Alguém", artworkUrl: "https://is1-ssl.mzstatic.com/a.jpg", sourceUrl: null, tracks: [{ name: "Glory Box", durationSec: 300 }] } });

beforeEach(() => {
  db.classicDay.findMany.mockResolvedValue([saiu("dummy", "2026-12-09"), saiu("africa-brasil", "2026-12-16")]);
  db.classicReview.findMany.mockResolvedValue([]);
  db.classicFavorita.findMany.mockResolvedValue([]);
  db.collectionEntry.findMany.mockResolvedValue([]);
});

describe("de um disco amado pras portas dele", () => {
  it("sem nota alta nem favorita, não há porta", async () => {
    db.classicReview.findMany.mockResolvedValue([{ albumKey: "dummy", rating: 3 }]);
    expect(await portasDoDia("u", null, agora)).toBeNull();
  });

  it("abre no disco pedido, com a nota e o que já foi guardado", async () => {
    db.classicReview.findMany.mockResolvedValue([{ albumKey: "dummy", rating: 5 }]);
    db.classicFavorita.findMany.mockResolvedValue([{ albumKey: "africa-brasil", nome: "Taj Mahal" }]);
    db.collectionEntry.findMany.mockResolvedValue([{ sourceItemId: "dummy:ikes-rap-ii" }]);
    const portas = await portasDoDia("u", "dummy", agora);
    expect(portas?.disco).toMatchObject({ key: "dummy", nota: 5, dayKey: "2026-12-09", faixas: ["Glory Box"] });
    expect(portas?.portas.filter((porta) => porta.guardada).map((porta) => porta.id)).toEqual(["dummy:ikes-rap-ii"]);
    expect(portas?.outros.map((disco) => disco.key)).toEqual(["africa-brasil", "dummy"]);
  });

  it("um disco pedido que a pessoa não amou não abre", async () => {
    db.classicReview.findMany.mockResolvedValue([{ albumKey: "dummy", rating: 5 }]);
    expect((await portasDoDia("u", "africa-brasil", agora))?.disco.key).toBe("dummy");
  });

  it("a edição de amanhã, já sorteada, ainda não saiu", async () => {
    db.classicDay.findMany.mockResolvedValue([saiu("dummy", "2026-12-29")]);
    db.classicReview.findMany.mockResolvedValue([{ albumKey: "dummy", rating: 5 }]);
    expect(await portasDoDia("u", null, agora)).toBeNull();
    expect(await portaDoLeitor("u", "dummy:ikes-rap-ii", agora)).toBeNull();
  });

  it("pelo id, só a porta de um disco que já saiu pra quem pede", async () => {
    expect((await portaDoLeitor("u", "dummy:ikes-rap-ii", agora))?.artista).toBe("Isaac Hayes");
    expect(await portaDoLeitor("u", "blue-lines:qualquer", agora)).toBeNull();
    expect(await portaDoLeitor("u", "sem-dois-pontos", agora)).toBeNull();
  });
});
