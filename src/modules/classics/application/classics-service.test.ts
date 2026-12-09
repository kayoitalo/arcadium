import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
const { ClassicsService, originalTracks, pickAlbum } = await import("./classics-service");
const { CLASSICS, classicByKey } = await import("../domain/catalog");

const t = (trackName: string, disc = 1) => ({ trackName, disc, durationMs: 200_000 });

describe("a edição do disco", () => {
  it("fica com o disco 1 e tira só a bônus pendurada no fim", () => {
    const tracks = [t("Angel"), t("Teardrop"), t("Group Four"), t("Teardrop (Mad Professor Mix)"), t("Angel (Live)", 2)];
    expect(originalTracks(tracks, 3).map((x) => x.name)).toEqual(["Angel", "Teardrop", "Group Four"]);
  });
  it("não corta faixa do original quando a edição divide uma em duas", () => {
    const names = ["Speak to Me", "Breathe", "On the Run", "Time", "Breathe (Reprise)", "The Great Gig in the Sky", "Money", "Us and Them", "Any Colour You Like", "Brain Damage", "Eclipse"];
    expect(originalTracks(names.map((n) => t(n)), 10).at(-1)?.name).toBe("Eclipse");
  });
  it("numa reedição de luxo, o que passa do original fica de fora", () => {
    expect(originalTracks(Array.from({ length: 14 }, (_, i) => t(`Faixa ${i + 1}`)), 12, true)).toHaveLength(12);
  });
  it("quando a busca por termo some com o disco, procura na discografia e prefere o tamanho original", async () => {
    const summary = (collectionId: string, albumName: string, trackCount: number) => ({ provider: "itunes", collectionId, storefront: "BR", artistName: "Pink Floyd", albumName, trackCount, releaseDate: null, sourceUrl: "https://music.apple.com/x", artworkUrl: null, fetchedAt: "", explicitness: null });
    const lookupEdition = vi.fn(async (id: string) => ({ album: summary(id, "x", 10), tracks: Array.from({ length: 10 }, (_, i) => ({ ...t(`F${i}`), trackId: String(i), artistName: "Pink Floyd", number: i + 1, previewUrl: null, sourceUrl: null })) }));
    const catalog = { searchEditions: vi.fn(async () => []), artistEditions: vi.fn(async () => [summary("11", "The Dark Side of the Moon", 11), summary("10", "The Dark Side of the Moon (50th Anniversary) [Remastered]", 10)]), lookupEdition };
    const edition = await new ClassicsService(catalog as never, { writeClassicStory: async () => null }).resolveEdition(classicByKey("dark-side")!);
    expect(catalog.artistEditions).toHaveBeenCalled();
    expect(lookupEdition).toHaveBeenCalledWith("10");
    expect(edition?.tracks).toHaveLength(10);
  });
  it("não aceita o disco de remixes nem o ao vivo com o mesmo nome", async () => {
    const summary = (collectionId: string, albumName: string, trackCount: number) => ({ provider: "itunes", collectionId, storefront: "BR", artistName: "Emicida", albumName, trackCount, releaseDate: null, sourceUrl: "https://music.apple.com/x", artworkUrl: null, fetchedAt: "", explicitness: null });
    const faixas = (sufixo: string) => Array.from({ length: 11 }, (_, i) => ({ ...t(`F${i}${sufixo}`), trackId: String(i), artistName: "Emicida", number: i + 1, previewUrl: null, sourceUrl: null }));
    const lookupEdition = vi.fn(async (id: string) => ({ album: summary(id, "AmarElo", 11), tracks: faixas(id === "vivo" ? " (Ao Vivo)" : "") }));
    const catalog = { searchEditions: vi.fn(async () => [summary("remix", "AmarElo (Remixes)", 11), summary("vivo", "AmarElo", 11), summary("estudio", "AmarElo", 11)]), lookupEdition };
    const edition = await new ClassicsService(catalog as never, { writeClassicStory: async () => null }).resolveEdition(classicByKey("amarelo")!);
    expect(lookupEdition).not.toHaveBeenCalledWith("remix");
    expect(edition?.collectionId).toBe("estudio");
  });
});

describe("a estante", () => {
  it("na mistura, dá uma volta pelos cadernos antes de repetir um", () => {
    const primeiros = CLASSICS.slice(0, 9).map((album) => album.genre);
    expect(new Set(primeiros).size).toBe(9);
  });
});

describe("o disco do dia", () => {
  it("segue o caderno escolhido e não repete o que já saiu", () => {
    const history = [{ albumKey: "dirt", dayKey: "2026-12-01" }, { albumKey: "dark-side", dayKey: "2026-12-02" }];
    const album = pickAlbum("rock", history, "rock");
    expect(album.genre).toBe("rock");
    expect(["dirt", "dark-side"]).not.toContain(album.key);
  });
  it("na mistura, não repete o gênero da véspera", () => {
    expect(pickAlbum("mistura", [], "pop").genre).not.toBe("pop");
  });
  it("acabou a estante: volta o que saiu há mais tempo", () => {
    const rock = CLASSICS.filter((a) => a.genre === "rock");
    const history = rock.map((a, i) => ({ albumKey: a.key, dayKey: `2026-11-${String(10 + i).padStart(2, "0")}` }));
    expect(pickAlbum("rock", history, null).key).toBe(rock[0].key);
  });
});
