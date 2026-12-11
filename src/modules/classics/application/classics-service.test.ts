import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
const { ClassicsService, originalTracks, partirAudicoes, pickAlbum, proximoDisco, sequencia, sortear, repescagens, REPESCAGEM_DIAS } = await import("./classics-service");
const { CLASSICS, COLLECTIONS, COLLECTION_SHELVES, MAX_COLLECTIONS_PER_ALBUM, classicByKey } = await import("../domain/catalog");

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
  it("num disco ao vivo, as faixas marcadas (Ao Vivo) são o próprio disco", async () => {
    const album = classicByKey("legiao-acustico")!;
    const summary = { provider: "itunes", collectionId: "acustico", storefront: "BR", artistName: album.artist, albumName: "Acústico MTV", trackCount: album.tracks, releaseDate: null, sourceUrl: "https://music.apple.com/x", artworkUrl: null, fetchedAt: "", explicitness: null };
    const tracks = Array.from({ length: album.tracks }, (_, i) => ({ ...t(`Faixa ${i} (Ao Vivo)`), trackId: String(i), artistName: album.artist, number: i + 1, previewUrl: null, sourceUrl: null }));
    const catalog = { searchEditions: vi.fn(async () => [summary]), lookupEdition: vi.fn(async () => ({ album: summary, tracks })) };
    const edition = await new ClassicsService(catalog as never, { writeClassicStory: async () => null }).resolveEdition(album);
    expect(edition?.tracks).toHaveLength(album.tracks);
  });
});

describe("a estante", () => {
  it("na mistura, dá uma volta pelos cadernos antes de repetir um", () => {
    const primeiros = CLASSICS.slice(0, 10).map((album) => album.genre);
    expect(new Set(primeiros).size).toBe(10);
  });
  it("cada disco entra em no máximo duas coleções, e toda coleção aponta pra disco que existe", () => {
    const uso = new Map<string, string[]>();
    for (const collection of COLLECTIONS) for (const key of collection.albums) {
      expect(classicByKey(key), `${collection.key}: ${key}`).not.toBeNull();
      uso.set(key, [...(uso.get(key) ?? []), collection.key]);
    }
    const demais = [...uso].filter(([, cols]) => cols.length > MAX_COLLECTIONS_PER_ALBUM);
    expect(demais).toEqual([]);
  });
  it("sem disco nem coleção repetidos, e toda prateleira tem coleção", () => {
    expect(new Set(CLASSICS.map((album) => album.key)).size).toBe(CLASSICS.length);
    expect(new Set(COLLECTIONS.map((collection) => collection.key)).size).toBe(COLLECTIONS.length);
    for (const shelf of COLLECTION_SHELVES) expect(COLLECTIONS.some((collection) => collection.shelf === shelf)).toBe(true);
  });
});

describe("outro disco", () => {
  it("sorteia um que ainda não saiu, no caderno do dia", () => {
    const rock = CLASSICS.filter((album) => album.genre === "rock");
    const used = new Set(rock.slice(1).map((album) => album.key));
    expect(sortear("rock", used, () => 0.99)?.key).toBe(rock[0].key);
  });
  it("com tudo ouvido, não sorteia nada", () => {
    expect(sortear("mistura", new Set(CLASSICS.map((album) => album.key)))).toBeNull();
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

describe("a repescagem", () => {
  it("o disco que ficou na banca volta uma semana depois, antes dos inéditos", () => {
    const history = [{ albumKey: "dark-side", dayKey: "2026-12-08", heard: 0 }, { albumKey: "black-sabbath", dayKey: "2026-12-09", heard: 7 }];
    expect(REPESCAGEM_DIAS).toBe(7);
    expect(pickAlbum("mistura", history, "rap", "2026-12-14").key).not.toBe("dark-side");
    expect(pickAlbum("mistura", history, "rap", "2026-12-15").key).toBe("dark-side");
  });
  it("só uma chance: ficou na banca de novo, vai pro fim da estante", () => {
    const history = [{ albumKey: "dark-side", dayKey: "2026-12-08", heard: 0 }, { albumKey: "dark-side", dayKey: "2026-12-15", heard: 0 }];
    expect(repescagens(history, "2026-12-30")).toEqual([]);
  });
  it("ouvido, mesmo pela metade, ou com o dia ainda aberto, não volta", () => {
    expect(repescagens([{ albumKey: "dark-side", dayKey: "2026-12-01", heard: 3 }], "2026-12-30")).toEqual([]);
    expect(repescagens([{ albumKey: "dark-side", dayKey: "2026-12-01", heard: null }], "2026-12-30")).toEqual([]);
  });
  it("respeita o caderno: no metal não volta disco de rock; na mistura, não repete o caderno da véspera", () => {
    const history = [{ albumKey: "dark-side", dayKey: "2026-12-01", heard: 0 }];
    expect(pickAlbum("metal", history, null, "2026-12-30").genre).toBe("metal");
    expect(pickAlbum("mistura", history, "rock", "2026-12-30").key).not.toBe("dark-side");
  });
});

describe("a crítica do leitor", () => {
  it("guarda nota inteira de 1 a 5 e o comentário sem espaço sobrando", async () => {
    const { cleanReview } = await import("../domain/review");
    expect(cleanReview(4, "  disco de cabeceira  ")).toEqual({ rating: 4, comment: "disco de cabeceira" });
    expect(cleanReview(5, "   ")).toEqual({ rating: 5, comment: null });
    expect(cleanReview(0, "x")).toBeNull();
    expect(cleanReview(6, null)).toBeNull();
    expect(cleanReview(3.5, null)).toBeNull();
  });
  it("só avalia disco que já saiu no jornal, e mandar de novo reescreve", async () => {
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, unknown> };
    const upsert = vi.fn(async () => ({}));
    prisma.classicDay = { findFirst: vi.fn(async ({ where }: { where: { albumKey: string } }) => (where.albumKey === "thriller" ? { id: "d1" } : null)) };
    prisma.classicReview = { upsert };
    const service = new ClassicsService({} as never, { writeClassicStory: async () => null });
    expect(await service.review("u1", "rumours", 5, "nunca saiu")).toBe(false);
    expect(await service.review("u1", "thriller", 9)).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
    expect(await service.review("u1", "thriller", 5, " obra-prima ")).toBe(true);
    expect(upsert).toHaveBeenCalledWith({
      where: { userId_albumKey: { userId: "u1", albumKey: "thriller" } },
      create: { userId: "u1", albumKey: "thriller", rating: 5, comment: "obra-prima" },
      update: { rating: 5, comment: "obra-prima" },
    });
  });
});

describe("a sequência", () => {
  it("conta dias seguidos com algum disco começado, e a 2ª edição no mesmo dia não vale dois", () => {
    const dias = [
      { dayKey: "2026-12-07", heard: 3 },
      { dayKey: "2026-12-08", heard: 10 }, { dayKey: "2026-12-08", heard: 2 },
      { dayKey: "2026-12-09", heard: 0 }, { dayKey: "2026-12-09", heard: 4 },
    ];
    expect(sequencia(dias, "2026-12-09")).toBe(3);
    // hoje ainda sem nada não quebra
    expect(sequencia([...dias, { dayKey: "2026-12-10", heard: 0 }], "2026-12-10")).toBe(3);
    expect(sequencia([{ dayKey: "2026-12-08", heard: 1 }], "2026-12-10")).toBe(0);
  });
});

describe("a 2ª edição", () => {
  const dia = "2026-12-10", agora = new Date(`${dia}T15:00:00Z`);
  const album = CLASSICS[0];
  const edition = { collectionId: "1", albumName: album.title, artistName: album.artist, artworkUrl: null, sourceUrl: null, tracks: [{ name: "Faixa A", durationSec: 200 }, { name: "Faixa B", durationSec: 200 }] };
  // o leitor pediu rock pra amanhã: a 2ª edição tem que respeitar
  const linha = (over: Record<string, unknown> = {}) => ({ id: "d0", userId: "u1", dayKey: dia, slot: 0, timezone: "UTC", albumKey: album.key, genre: "mistura", nextGenre: "rock", edition, storyStatus: null, story: null, result: null, createdAt: agora, updatedAt: agora, ...over });
  const monta = async (rows: Array<ReturnType<typeof linha>>, ouvidas: string[], falha?: Error) => {
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, unknown> };
    const create = vi.fn(async ({ data }: { data: Record<string, unknown> }) => { if (falha) throw falha; return linha({ id: "d1", ...data }); });
    prisma.$transaction = async (ops: Array<Promise<unknown>>) => Promise.all(ops);
    const updateMany = vi.fn(async () => ({ count: 1 }));
    prisma.user = { findUnique: async () => ({ timezone: "UTC" }) };
    prisma.classicDay = { findUnique: async () => rows.find((row) => row.slot === 0) ?? null, findFirst: async () => rows.at(-1) ?? null, findMany: async () => rows, create, updateMany };
    prisma.listeningEvent = { findMany: async () => ouvidas.map((track, i) => ({ rawArtistName: album.artist, rawTrackName: track, playedAt: new Date(Date.parse(`${dia}T10:00:00Z`) + i * 200_000) })) };
    prisma.providerConnection = { findUnique: async () => null };
    return { create, updateMany, service: new ClassicsService({} as never, { writeClassicStory: async () => null }) };
  };

  it("só roda depois que o disco do dia fechou", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const { create, service } = await monta([linha()], ["Faixa A"]);
    expect(await service.segundaEdicao("u1", agora)).toBe(false);
    expect(create).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
  it("fechou: puxa o disco que a folha anunciava pra amanhã e fecha a conta da 1ª", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const { create, updateMany, service } = await monta([linha()], ["Faixa A", "Faixa B"]);
    expect(await service.segundaEdicao("u1", agora)).toBe(true);
    const amanha = proximoDisco([{ albumKey: album.key, dayKey: dia, heard: null }], "rock", album.genre, dia);
    expect(amanha.genre).toBe("rock");
    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({ dayKey: dia, slot: 1, albumKey: amanha.key, genre: "rock", nextGenre: "rock" }) });
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: "d0" }), data: { result: expect.objectContaining({ heard: 2, complete: true }) } }));
    vi.unstubAllEnvs();
  });
  it("uma por dia", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const { create, service } = await monta([linha({ result: { heard: 2, total: 2, last: 1, breaks: 0, complete: true, tacada: true } }), linha({ id: "d1", slot: 1 })], ["Faixa A", "Faixa B"]);
    expect(await service.segundaEdicao("u1", agora)).toBe(false);
    expect(create).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
  it("duas abas juntas: a segunda desiste quieta; qualquer outra falha do banco aparece", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const corrida = await monta([linha()], ["Faixa A", "Faixa B"], Object.assign(new Error("unique"), { code: "P2002" }));
    expect(await corrida.service.segundaEdicao("u1", agora)).toBe(false);
    const caiu = await monta([linha()], ["Faixa A", "Faixa B"], new Error("conexão caiu"));
    await expect(caiu.service.segundaEdicao("u1", agora)).rejects.toThrow("conexão caiu");
    vi.unstubAllEnvs();
  });
});

describe("as audições de um dia com duas edições", () => {
  const ouvida = (at: number) => ({ artist: "X", track: `t${at}`, at });
  const dia = [100, 200, 300, 400, 500].map(ouvida);
  it("a 1ª conta até a 2ª sair; a 2ª, depois da faixa que fechou a 1ª", () => {
    const { primeira, segunda } = partirAudicoes(dia, 450, 250);
    expect(primeira.map((l) => l.at)).toEqual([100, 200, 300, 400]);
    // quem começou o disco de amanhã antes de apertar o botão não perde a faixa
    expect(segunda.map((l) => l.at)).toEqual([300, 400, 500]);
  });
  it("sem saber quando a 1ª fechou, a 2ª conta desde que saiu", () => {
    expect(partirAudicoes(dia, 450, null).segunda.map((l) => l.at)).toEqual([500]);
  });
});
