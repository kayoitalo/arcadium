import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/prisma", () => ({ prisma: {} }));
const { ClassicsService } = await import("./classics-service");
const { isDayKey } = await import("../domain/calendar");
const { originalTracks, partirAudicoes, pickAlbum, proximoDiscoAntigo, semanaDe, repescagens, REPESCAGEM_DIAS } = await import("../domain/selecao");
const { CLASSICS, COLLECTIONS, COLLECTION_SHELVES, MAX_COLLECTIONS_PER_ALBUM, classicByKey } = await import("../domain/catalog");
const { trackIndex } = await import("../domain/progress");
const { manchetesDoDisco } = await import("../domain/materias");
const { EDICOES_APPLE, edicaoApple } = await import("../domain/edicoes-apple");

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
    const edition = await new ClassicsService(catalog as never).resolveEdition({ ...classicByKey("dark-side")!, key: "sem-numero-fixo" });
    expect(catalog.artistEditions).toHaveBeenCalled();
    expect(lookupEdition).toHaveBeenCalledWith("10", { soMusicas: true });
    expect(edition?.tracks).toHaveLength(10);
  });
  it("não aceita o disco de remixes nem o ao vivo com o mesmo nome", async () => {
    const summary = (collectionId: string, albumName: string, trackCount: number) => ({ provider: "itunes", collectionId, storefront: "BR", artistName: "Emicida", albumName, trackCount, releaseDate: null, sourceUrl: "https://music.apple.com/x", artworkUrl: null, fetchedAt: "", explicitness: null });
    const faixas = (sufixo: string) => Array.from({ length: 11 }, (_, i) => ({ ...t(`F${i}${sufixo}`), trackId: String(i), artistName: "Emicida", number: i + 1, previewUrl: null, sourceUrl: null }));
    const lookupEdition = vi.fn(async (id: string) => ({ album: summary(id, "AmarElo", 11), tracks: faixas(id === "vivo" ? " (Ao Vivo)" : "") }));
    const catalog = { searchEditions: vi.fn(async () => [summary("remix", "AmarElo (Remixes)", 11), summary("vivo", "AmarElo", 11), summary("estudio", "AmarElo", 11)]), lookupEdition };
    const edition = await new ClassicsService(catalog as never).resolveEdition({ ...classicByKey("amarelo")!, key: "sem-numero-fixo" });
    expect(lookupEdition).not.toHaveBeenCalledWith("remix", expect.anything());
    expect(edition?.collectionId).toBe("estudio");
  });
  it("a edição conferida à mão vai direto pelo número; se a Apple tirar do ar, a busca volta a valer", async () => {
    const album = classicByKey("leandro-leonardo-4")!, id = edicaoApple(album.key)!;
    const summary = (collectionId: string, trackCount = album.tracks) => ({ provider: "itunes", collectionId, storefront: "BR", artistName: album.artist, albumName: "Volume 4", trackCount, releaseDate: null, sourceUrl: "https://music.apple.com/x", artworkUrl: null, fetchedAt: "", explicitness: null });
    const faixas = (n: number) => Array.from({ length: n }, (_, i) => ({ ...t(`F${i}`), trackId: String(i), artistName: album.artist, number: i + 1, previewUrl: null, sourceUrl: null }));
    const catalog = { searchEditions: vi.fn(async () => [summary("busca")]), lookupEdition: vi.fn(async (pedido: string) => ({ album: summary(pedido), tracks: faixas(album.tracks) }) as unknown) };
    expect((await new ClassicsService(catalog as never).resolveEdition(album))?.collectionId).toBe(id);
    expect(catalog.searchEditions).not.toHaveBeenCalled();
    catalog.lookupEdition.mockImplementation(async (pedido: string) => (pedido === id ? null : { album: summary(pedido), tracks: faixas(album.tracks) }));
    expect((await new ClassicsService(catalog as never).resolveEdition(album))?.collectionId).toBe("busca");
    // faltou música, e não só um vídeo: não serve
    catalog.lookupEdition.mockImplementation(async (pedido: string) => ({ album: summary(pedido), tracks: faixas(album.tracks - 1) }));
    expect(await new ClassicsService(catalog as never).resolveEdition(album)).toBeNull();
  });
  it("numa coletânea, a faixa guarda o artista dela, e a audição dele conta só nela", () => {
    const tracks = originalTracks([{ ...t("Baby (Remastered)"), artistName: "Gal Costa & Caetano Veloso" }, { ...t("Bat Macumba"), artistName: "Gilberto Gil" }, { ...t("Hino"), artistName: "Vários intérpretes" }], 3, false, 1, ["Vários Artistas", "Vários intérpretes"]);
    expect(tracks.map((x) => x.artist)).toEqual(["Gal Costa & Caetano Veloso", "Gilberto Gil", undefined]);
    const ouve = (artist: string, track: string) => trackIndex(tracks, ["Vários Artistas", "Vários intérpretes"], { artist, track });
    expect(ouve("Gal Costa", "Baby")).toBe(0);
    expect(ouve("Gilberto Gil", "Bat Macumba")).toBe(1);
    expect(ouve("Gilberto Gil", "Baby")).toBe(-1);
    expect(ouve("Os Mutantes", "Baby")).toBe(-1);
  });
  it("a reedição remixada conta como o disco, e o disco como ela; um club mix, não", () => {
    const conta = (daEdicao: string, ouvida: string) => trackIndex([{ name: daEdicao, durationSec: 160 }], ["The Beatles"], { artist: "The Beatles", track: ouvida }) === 0;
    expect(conta("Taxman (2022 Mix)", "Taxman - Remastered 2009")).toBe(true);
    expect(conta("Taxman (Remastered 2009)", "Taxman - 2022 Mix")).toBe(true);
    expect(conta("Taxman (Remastered 2009)", "Taxman (Club Mix)")).toBe(false);
    expect(conta("Taxman (Remastered 2009)", "Taxman (Live 2022)")).toBe(false);
  });
  it("fica com o original antes do censurado, do remixado e do acústico, mesmo que a busca só traga esses", async () => {
    const album = classicByKey("revolver")!;
    const summary = (collectionId: string, albumName: string, trackCount: number, explicitness = "notExplicit") => ({ provider: "itunes", collectionId, storefront: "BR", artistName: album.artist, albumName, trackCount, releaseDate: null, sourceUrl: "https://music.apple.com/x", artworkUrl: null, fetchedAt: "", explicitness });
    const busca = [summary("acustico", "Revolver (Acoustic)", 14), summary("mix", "Revolver (2022 Mix)", 14), summary("limpo", "Revolver", 14, "cleaned")];
    const catalog = { searchEditions: vi.fn(async () => busca), artistEditions: vi.fn(async () => [summary("original", "Revolver (Remastered)", 16)]),
      lookupEdition: vi.fn(async (id: string) => ({ album: summary(id, "Revolver", 14), tracks: Array.from({ length: 14 }, (_, i) => ({ ...t(`F${i}`), trackId: String(i), artistName: album.artist, number: i + 1, previewUrl: null, sourceUrl: null })) })) };
    const escolhida = async () => { catalog.lookupEdition.mockClear(); await new ClassicsService(catalog as never).resolveEdition({ ...album, key: "sem-numero-fixo" }); return catalog.lookupEdition.mock.calls[0]?.[0]; };
    expect(await escolhida()).toBe("original");
    catalog.artistEditions.mockResolvedValue([]);
    expect(await escolhida()).toBe("mix");
    busca.splice(1, 1);
    expect(await escolhida()).toBe("limpo");
    busca.splice(1, 1);
    expect(await escolhida()).toBeUndefined();
  });
  it("todo disco da estante tem o número dele na Apple, menos os quatro que a loja do Brasil não tem", () => {
    expect(CLASSICS.filter((album) => !edicaoApple(album.key)).map((album) => album.key).sort()).toEqual(["aclame", "coisas", "hip-hop-tuning", "lado-b"]);
  });
  it("cada edição conferida é de um disco da estante, uma pra cada", () => {
    for (const key of Object.keys(EDICOES_APPLE)) expect(classicByKey(key), key).not.toBeNull();
    expect(new Set(Object.values(EDICOES_APPLE)).size).toBe(Object.keys(EDICOES_APPLE).length);
    for (const id of Object.values(EDICOES_APPLE)) expect(id).toMatch(/^\d+$/);
  });
  it("num disco ao vivo, as faixas marcadas (Ao Vivo) são o próprio disco", async () => {
    const album = classicByKey("legiao-acustico")!;
    const summary = { provider: "itunes", collectionId: "acustico", storefront: "BR", artistName: album.artist, albumName: "Acústico MTV", trackCount: album.tracks, releaseDate: null, sourceUrl: "https://music.apple.com/x", artworkUrl: null, fetchedAt: "", explicitness: null };
    const tracks = Array.from({ length: album.tracks }, (_, i) => ({ ...t(`Faixa ${i} (Ao Vivo)`), trackId: String(i), artistName: album.artist, number: i + 1, previewUrl: null, sourceUrl: null }));
    const catalog = { searchEditions: vi.fn(async () => [summary]), lookupEdition: vi.fn(async () => ({ album: summary, tracks })) };
    const edition = await new ClassicsService(catalog as never).resolveEdition(album);
    expect(edition?.tracks).toHaveLength(album.tracks);
  });
});

describe("a estante", () => {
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
    // sem faixa no dia, mas ouvido depois: não ficou na banca
    expect(repescagens([{ albumKey: "dark-side", dayKey: "2026-12-01", heard: 0, voltou: true }], "2026-12-30")).toEqual([]);
    expect(repescagens([{ albumKey: "dark-side", dayKey: "2026-12-01", heard: 0, voltou: true, devolvido: true }], "2026-12-30")).toEqual(["dark-side"]);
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
    const nada = { rating: null, comment: null, familiaridade: null, contexto: null };
    expect(cleanReview({ rating: 4, comment: "  disco de cabeceira  " })).toEqual({ ...nada, rating: 4, comment: "disco de cabeceira" });
    expect(cleanReview({ rating: 5, comment: "   " })).toEqual({ ...nada, rating: 5 });
    expect(cleanReview({ rating: 0, comment: "x" })).toBeNull();
    expect(cleanReview({ rating: 6 })).toBeNull();
    expect(cleanReview({ rating: 3.5 })).toBeNull();
  });
  it("sem estrela continua sem estrela, nunca vira zero; vazia não é crítica", async () => {
    const { cleanReview, lerCritica } = await import("../domain/review");
    expect(cleanReview({ comment: "ainda digerindo", familiaridade: "primeira", contexto: "  no ônibus,\n de fone " })).toEqual({ rating: null, comment: "ainda digerindo", familiaridade: "primeira", contexto: "no ônibus, de fone" });
    expect(cleanReview({ rating: null, comment: "  ", contexto: "" })).toBeNull();
    expect(cleanReview({ comment: "a".repeat(5000) })?.comment).toHaveLength(4000);
    expect(lerCritica({ rating: null, comment: "x", familiaridade: "inventada" })).toEqual({ rating: null, comment: "x", familiaridade: null, contexto: null });
    expect(lerCritica({ rating: 0, comment: null }).rating).toBeNull();
  });
  it("só avalia disco que já saiu no jornal, e mandar de novo reescreve", async () => {
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, unknown> };
    const upsert = vi.fn(async () => ({}));
    prisma.classicDay = { findFirst: vi.fn(async ({ where }: { where: { albumKey: string } }) => (where.albumKey === "thriller" ? { id: "d1" } : null)) };
    prisma.classicReview = { upsert };
    const service = new ClassicsService({} as never);
    expect(await service.review("u1", "rumours", { rating: 5, comment: "nunca saiu" })).toBe(false);
    expect(await service.review("u1", "thriller", { rating: 9 })).toBe(false);
    expect(upsert).not.toHaveBeenCalled();
    expect(await service.review("u1", "thriller", { rating: 5, comment: " obra-prima " })).toBe(true);
    expect(upsert).toHaveBeenCalledWith({
      where: { userId_albumKey: { userId: "u1", albumKey: "thriller" } },
      create: { userId: "u1", albumKey: "thriller", rating: 5, comment: "obra-prima", familiaridade: null, contexto: null },
      update: { rating: 5, comment: "obra-prima", familiaridade: null, contexto: null },
    });
  });
  it("a favorita: só faixa de disco que saiu no jornal; marca com o nome e a anotação, desmarca apagando", async () => {
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, unknown> };
    const faixas = [{ name: "Wanna Be Startin' Somethin'", durationSec: 363 }, { name: "Baby Be Mine", durationSec: 260 }];
    const guardadas: Array<{ faixa: number; nota: string | null }> = [];
    const upsert = vi.fn(async ({ create }: { create: { faixa: number; nota: string | null } }) => { guardadas.push({ faixa: create.faixa, nota: create.nota }); return {}; });
    const deleteMany = vi.fn(async () => { guardadas.length = 0; return { count: 1 }; });
    prisma.classicDay = { findMany: vi.fn(async ({ where }: { where: { albumKey: string } }) => (where.albumKey === "thriller" ? [{ edition: { collectionId: "1", albumName: "Thriller", artistName: "Michael Jackson", artworkUrl: null, sourceUrl: null, tracks: faixas } }] : [])) };
    prisma.classicFavorita = { upsert, deleteMany, findMany: vi.fn(async () => [...guardadas]) };
    const service = new ClassicsService({} as never);
    expect(await service.favorita("u1", "rumours", 0, true)).toBeNull();
    expect(await service.favorita("u1", "thriller", 7, true)).toBeNull();
    expect(upsert).not.toHaveBeenCalled();
    expect(await service.favorita("u1", "thriller", 1, true, "  o baixo  ")).toEqual([{ i: 1, nota: "o baixo" }]);
    expect(upsert).toHaveBeenCalledWith({
      where: { userId_albumKey_faixa: { userId: "u1", albumKey: "thriller", faixa: 1 } },
      create: { userId: "u1", albumKey: "thriller", faixa: 1, nome: "Baby Be Mine", nota: "o baixo" },
      update: { nome: "Baby Be Mine", nota: "o baixo" },
    });
    expect(await service.favorita("u1", "thriller", 1, false)).toEqual([]);
    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: "u1", albumKey: "thriller", faixa: 1 } });
  });
});

describe("a semana", () => {
  // 7 de dezembro de 2026 é segunda
  it("conta os discos que fecharam de segunda a domingo; dois no mesmo dia valem dois", () => {
    expect(semanaDe(["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-08", "2026-12-13", "2026-12-14"], "2026-12-13")).toEqual({ inteiros: 4, meta: 4, boas: 1 });
  });
  it("a semana que ainda corre não quebra as boas de antes, e uma semana fraca que passou recomeça a conta", () => {
    const boa = (segunda: number) => [0, 1, 2, 3].map((d) => `2026-12-${String(segunda + d).padStart(2, "0")}`);
    expect(semanaDe([...boa(7), ...boa(14)], "2026-12-21")).toEqual({ inteiros: 0, meta: 4, boas: 2 });
    expect(semanaDe([...boa(7), ...boa(14), ...boa(21)], "2026-12-25").boas).toBe(3);
    expect(semanaDe([...boa(7), "2026-12-14"], "2026-12-22").boas).toBe(0);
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
    prisma.classicVolta = { findMany: async () => [] };
    return { create, updateMany, service: new ClassicsService({} as never) };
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
    // a linha é de antes do anúncio guardado: a folha anunciava pela regra antiga
    const amanha = proximoDiscoAntigo([{ albumKey: album.key, dayKey: dia, heard: null }], "rock", album.genre, dia);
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
  it("quem só tem o Spotify: as tocadas de agora entram antes de decidir, mesmo sem visita no meio pra guardar", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const spotify = { albumId: "sp", uri: "spotify:album:sp", url: "https://open.spotify.com/album/sp", ouvidas: [] };
    const { create, updateMany } = await monta([linha({ spotify })], []);
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, Record<string, unknown>> };
    prisma.providerConnection.findFirst = async () => ({ id: "c1" });
    const toca = (track: string, at: string) => ({ artist: album.artist, artists: [album.artist], track, at: Date.parse(at) / 1000, albumId: "sp", trackNumber: 1, discNumber: 1 });
    const port = { catalogo: () => false, conta: async () => "conta" as const, recentes: async () => [toca("Faixa A", `${dia}T12:00:00Z`), toca("Faixa B", `${dia}T12:04:00Z`)], agora: async () => null, procurar: async () => null, guardado: async () => null };
    expect(await new ClassicsService({} as never, port as never).segundaEdicao("u1", agora)).toBe(true);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ id: "d0", updatedAt: agora }), data: { spotify: expect.objectContaining({ ouvidas: [expect.objectContaining({ i: 0 }), expect.objectContaining({ i: 1 })] }) } }));
    expect(create).toHaveBeenCalled();
    vi.unstubAllEnvs();
  });
  it("a busca do disco falhou: as tocadas contam assim mesmo, e o disco fica pra procurar depois", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const { create, updateMany } = await monta([linha()], []);
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, Record<string, unknown>> };
    prisma.providerConnection.findFirst = async () => ({ id: "c1" });
    const toca = (track: string, at: string) => ({ artist: album.artist, artists: [album.artist], track, at: Date.parse(at) / 1000, albumId: null, trackNumber: 0, discNumber: 1 });
    const port = { catalogo: () => true, conta: async () => "conta" as const, recentes: async () => [toca("Faixa A", `${dia}T12:00:00Z`), toca("Faixa B", `${dia}T12:04:00Z`)], agora: async () => null, procurar: async () => { throw new Error("429"); }, guardado: async () => null };
    expect(await new ClassicsService({} as never, port as never).segundaEdicao("u1", agora)).toBe(true);
    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { spotify: expect.objectContaining({ albumId: null, procurado: false, ouvidas: [expect.objectContaining({ i: 0 }), expect.objectContaining({ i: 1 })] }) } }));
    expect(create).toHaveBeenCalled();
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

describe("voltar numa edição que passou", () => {
  const ontem = "2026-12-09", agora = new Date("2026-12-10T15:00:00Z");
  const album = CLASSICS[0], outro = CLASSICS[1];
  const faixas = [{ name: "Faixa A", durationSec: 200 }, { name: "Faixa B", durationSec: 200 }, { name: "Faixa C", durationSec: 200 }];
  const edicao = (disco: typeof album) => ({ collectionId: disco.key, albumName: disco.title, artistName: disco.artist, artworkUrl: null, sourceUrl: null, tracks: faixas });
  const linha = (over: Record<string, unknown> = {}) => ({ id: "d0", userId: "u1", dayKey: ontem, slot: 0, timezone: "UTC", albumKey: album.key, genre: "mistura", nextGenre: "mistura", edition: edicao(album), storyStatus: null, story: null, result: null, createdAt: new Date(`${ontem}T00:00:00Z`), updatedAt: agora, ...over });
  const monta = async (rows: Array<ReturnType<typeof linha>>, ouvidas: Array<{ artist: string; track: string; at: string }>) => {
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, unknown> };
    prisma.user = { findUnique: async () => ({ timezone: "UTC" }) };
    // o banco de mentira respeita o filtro de data: o serviço tem que pedir só o mês ou o dia que precisa
    type Filtro = { dayKey?: string | { lt?: string; gte?: string; lte?: string } };
    const passa = (row: ReturnType<typeof linha>, where: Filtro = {}) => {
      const f = where.dayKey;
      if (f === undefined) return true;
      if (typeof f === "string") return row.dayKey === f;
      return (!f.lt || row.dayKey < f.lt) && (!f.gte || row.dayKey >= f.gte) && (!f.lte || row.dayKey <= f.lte);
    };
    const ordem = [...rows].sort((x, y) => x.dayKey.localeCompare(y.dayKey) || x.slot - y.slot);
    pedidos.length = 0;
    prisma.classicDay = {
      findUnique: async ({ where }: { where: { userId_dayKey_slot: { dayKey: string; slot: number } } }) => rows.find((row) => row.dayKey === where.userId_dayKey_slot.dayKey && row.slot === where.userId_dayKey_slot.slot) ?? null,
      findMany: async ({ where }: { where?: Filtro } = {}) => { pedidos.push(where ?? {}); return ordem.filter((row) => passa(row, where)); },
      findFirst: async ({ where }: { where?: Filtro } = {}) => ordem.find((row) => passa(row, where)) ?? null,
      count: async ({ where }: { where?: Filtro } = {}) => ordem.filter((row) => passa(row, where)).length,
      updateMany: async () => ({ count: 0 }),
    };
    prisma.classicReview = { findMany: async () => [{ albumKey: album.key, rating: 4, comment: "voltaria", createdAt: new Date(`${ontem}T20:00:00Z`) }] };
    prisma.classicRevisita = { findMany: async () => [] };
    prisma.listeningEvent = { findMany: async () => ouvidas.map((o) => ({ rawArtistName: o.artist, rawTrackName: o.track, playedAt: new Date(o.at) })) };
    prisma.classicVolta = { findMany: async () => [] };
    prisma.providerConnection = { findUnique: async () => null };
    return new ClassicsService({} as never);
  };
  const fechou = { heard: 3, total: 3, last: 2, breaks: 1, complete: true, tacada: false };
  const pedidos: Array<Record<string, unknown>> = [];

  it("abre a folha como o dia terminou: a manchete do placar guardado, as faixas ouvidas e a crítica, sem nada ao vivo", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const service = await monta([linha({ result: fechou })], [
      { artist: album.artist, track: "Faixa A", at: `${ontem}T10:00:00Z` }, { artist: album.artist, track: "Faixa B", at: `${ontem}T10:04:00Z` },
      { artist: album.artist, track: "Faixa C", at: `${ontem}T14:00:00Z` },
    ]);
    const [edicaoDeOntem, ...resto] = await service.day("u1", ontem, agora);
    expect(resto).toHaveLength(0);
    expect(edicaoDeOntem).toMatchObject({ dayKey: ontem, slot: 0, editionNo: 1, podeSegunda: false, playing: null, review: { rating: 4, comment: "voltaria" } });
    expect(edicaoDeOntem.headline).toEqual({ chapeu: "fechou", h: manchetesDoDisco(album.key)!.estreia, fina: "3 de 3, com 1 quebra.", extra: false });
    expect(edicaoDeOntem.progress.heard).toEqual([0, 1, 2]);
    // o placar guardado (de antes do intervalo) conta 1 quebra; as audições de novo mostram o que foi: um intervalo
    expect(edicaoDeOntem.progress.breaks).toHaveLength(0);
    expect(edicaoDeOntem.progress.intervalos).toEqual([{ at: 2 }]);
    vi.unstubAllEnvs();
  });
  it("o dia que a tocada repetida tirou a tacada é recontado uma vez, e o que perdeu audição fica como estava", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    // cada faixa de novo quando acaba: a mesma tocada vista por outra fonte
    const toca = (track: string, inicio: string) => [{ artist: album.artist, track, at: inicio }, { artist: album.artist, track, at: new Date(Date.parse(inicio) + 205_000).toISOString() }];
    const semTacada = { heard: 3, total: 3, last: 2, breaks: 0, intervalos: 0, complete: true, tacada: false };
    const service = await monta([linha({ result: semTacada }), linha({ id: "d9", dayKey: "2026-12-08", albumKey: outro.key, edition: edicao(outro), result: semTacada })], [
      ...toca("Faixa A", `${ontem}T10:00:00Z`), ...toca("Faixa B", `${ontem}T10:03:20Z`), ...toca("Faixa C", `${ontem}T10:06:40Z`),
    ]);
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: { classicDay: Record<string, unknown> } };
    const updateMany = vi.fn(async () => ({ count: 1 }));
    prisma.classicDay.updateMany = updateMany;
    await service.day("u1", ontem, agora);
    const gravado = (id: string) => (updateMany.mock.calls as unknown as Array<[{ where: { id: string; updatedAt?: Date }; data: { result: Record<string, unknown> } }]>)
      // só a gravação da recontagem (o banco de mentira não filtra o resultado vazio do fechamento)
      .find(([arg]) => arg.where.id === id && arg.where.updatedAt)?.[0].data.result;
    expect(gravado("d0")).toMatchObject({ heard: 3, complete: true, tacada: true, ouvidas: [0, 1, 2], contagem: 3 });
    // o disco do dia 8 é de outro artista: no banco não sobrou audição dele, e o placar guardado não se perde
    expect(gravado("d9")).toEqual({ ...semTacada, contagem: 3 });
    vi.unstubAllEnvs();
  });
  it("o dia que ficou pela metade ganha quais faixas foram, com o placar igual; sem audição guardada, fica como estava", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const metade = { heard: 2, total: 3, last: 2, breaks: 1, intervalos: 0, complete: false, tacada: false, contagem: 2 };
    const service = await monta([linha({ result: metade }), linha({ id: "d9", dayKey: "2026-12-08", albumKey: outro.key, edition: edicao(outro), result: metade })], [
      { artist: album.artist, track: "Faixa A", at: `${ontem}T10:00:00Z` }, { artist: album.artist, track: "Faixa C", at: `${ontem}T10:04:00Z` },
    ]);
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: { classicDay: Record<string, unknown> } };
    const updateMany = vi.fn(async () => ({ count: 1 }));
    prisma.classicDay.updateMany = updateMany;
    await service.day("u1", ontem, agora);
    const gravado = (id: string) => (updateMany.mock.calls as unknown as Array<[{ where: { id: string; updatedAt?: Date }; data: { result: Record<string, unknown> } }]>)
      .find(([arg]) => arg.where.id === id && arg.where.updatedAt)?.[0].data.result;
    expect(gravado("d0")).toEqual({ ...metade, ouvidas: [0, 2], contagem: 3 });
    expect(gravado("d9")).toEqual({ ...metade, contagem: 3 });
    vi.unstubAllEnvs();
  });
  it("a visita lê a crítica do dono sem saber onde ele ouviu", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const dono = await monta([linha({ result: fechou })], []);
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, unknown> };
    prisma.classicReview = { findMany: async () => [{ albumKey: album.key, rating: null, comment: "voltaria", contexto: "em casa", createdAt: new Date(`${ontem}T20:00:00Z`) }] };
    expect((await dono.day("u1", ontem, agora))[0].review).toMatchObject({ rating: null, comment: "voltaria", contexto: "em casa", revisavel: true });
    expect((await new ClassicsService({} as never, undefined, false).day("u1", ontem, agora))[0].review).toMatchObject({ comment: "voltaria", contexto: null });
    vi.unstubAllEnvs();
  });
  it("um dia que ainda não fechou a conta não mostra o placar parcial como final", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const service = await monta([linha({ result: null })], [{ artist: album.artist, track: "Faixa A", at: `${ontem}T10:00:00Z` }]);
    const [aberta] = await service.day("u1", ontem, agora);
    expect(aberta.headline).toMatchObject({ chapeu: "na gráfica", extra: false });
    // o que já foi contado aparece na tira, sem virar manchete
    expect(aberta.progress.heard).toEqual([0]);
    vi.unstubAllEnvs();
  });
  it("hoje não é arquivo, e dia sem edição volta vazio", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const service = await monta([linha({ dayKey: "2026-12-10" })], []);
    expect(await service.day("u1", "2026-12-10", agora)).toEqual([]);
    expect(await service.day("u1", "2026-12-08", agora)).toEqual([]);
    vi.unstubAllEnvs();
  });
  it("um dia com 2ª edição abre as duas, cada uma com as suas faixas", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const saiu = new Date(`${ontem}T11:00:00Z`);
    const service = await monta([
      linha({ result: { ...fechou, breaks: 0, tacada: true } }),
      linha({ id: "d1", slot: 1, albumKey: outro.key, edition: edicao(outro), createdAt: saiu, result: { heard: 1, total: 3, last: 0, breaks: 0, complete: false, tacada: false } }),
    ], [
      { artist: album.artist, track: "Faixa A", at: `${ontem}T10:00:00Z` }, { artist: album.artist, track: "Faixa B", at: `${ontem}T10:03:20Z` }, { artist: album.artist, track: "Faixa C", at: `${ontem}T10:06:40Z` },
      { artist: outro.artist, track: "Faixa A", at: `${ontem}T12:00:00Z` },
    ]);
    const [primeira, segunda] = await service.day("u1", ontem, agora);
    expect(primeira).toMatchObject({ slot: 0, editionNo: 1, headline: { chapeu: "edição extra", extra: true } });
    // a 1ª conta só o que tocou antes da 2ª sair
    expect(primeira.progress.heard).toEqual([0, 1, 2]);
    expect(segunda).toMatchObject({ slot: 1, editionNo: 2, album: { key: outro.key }, headline: { chapeu: "pela metade" } });
    expect(segunda.progress.heard).toEqual([0]);
    vi.unstubAllEnvs();
  });
  it("o calendário de outro mês traz os dias, a 2ª edição marcada e até onde dá pra voltar", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const service = await monta([
      linha({ id: "o1", dayKey: "2026-10-14", result: fechou }),
      linha({ id: "n1", dayKey: "2026-11-29", result: fechou }), linha({ id: "n2", dayKey: "2026-11-30", result: { ...fechou, heard: 0, complete: false } }),
      linha({ id: "n3", dayKey: "2026-11-30", slot: 1, albumKey: outro.key }), linha({ result: fechou }),
    ], []);
    const nov = await service.month("u1", "2026-11", agora);
    // dá pra voltar até outubro, o mês da primeira edição, e não só até o mês pedido
    expect(nov).toMatchObject({ year: 2026, month: 11, today: 32, hoje: "2026-12-10", primeiro: "2026-10" });
    // o banco só foi lido no mês de novembro
    expect(pedidos).toContainEqual(expect.objectContaining({ dayKey: { gte: "2026-11-01", lte: "2026-11-31" } }));
    expect(nov.days).toEqual([
      expect.objectContaining({ day: 29, dayKey: "2026-11-29", state: "inteiro", segunda: false, outra: null }),
      expect.objectContaining({ day: 30, dayKey: "2026-11-30", state: null, segunda: true, outra: expect.objectContaining({ slot: 1, albumKey: outro.key }) }),
    ]);
    vi.unstubAllEnvs();
  });
});

describe("a estante e a sala", () => {
  const ontem = "2026-12-09", agora = new Date("2026-12-10T15:00:00Z");
  const [album, outro, terceiro] = CLASSICS;
  const faixas = [{ name: "Faixa A", durationSec: 300 }, { name: "Faixa B", durationSec: 300 }];
  const edicao = (disco: typeof album) => ({ collectionId: disco.key, albumName: disco.title, artistName: disco.artist, artworkUrl: `https://is1-ssl.mzstatic.com/${disco.key}.jpg`, sourceUrl: null, tracks: faixas });
  const spotify = { albumId: "a", uri: "spotify:album:a", url: "https://open.spotify.com/album/a", ouvidas: [], procurado: true };
  const linha = (over: Record<string, unknown> = {}) => ({ id: "d0", userId: "u1", dayKey: ontem, slot: 0, timezone: "UTC", albumKey: album.key, genre: "mistura", nextGenre: "mistura", edition: edicao(album), spotify, storyStatus: null, story: null, result: null, createdAt: new Date(`${ontem}T00:00:00Z`), updatedAt: agora, ...over });
  const monta = async (rows: Array<ReturnType<typeof linha>>) => {
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, unknown> };
    type Filtro = { dayKey?: string | { lt?: string }; slot?: number };
    const passa = (row: ReturnType<typeof linha>, where: Filtro = {}) =>
      (where.slot === undefined || row.slot === where.slot) && (where.dayKey === undefined || (typeof where.dayKey === "string" ? row.dayKey === where.dayKey : !where.dayKey.lt || row.dayKey < where.dayKey.lt));
    const ordem = [...rows].sort((x, y) => x.dayKey.localeCompare(y.dayKey) || x.slot - y.slot);
    prisma.user = { findUnique: async () => ({ timezone: "UTC" }) };
    prisma.classicDay = {
      findMany: async ({ where }: { where?: Filtro } = {}) => ordem.filter((row) => passa(row, where)),
      findFirst: async ({ where }: { where?: Filtro } = {}) => [...ordem].reverse().find((row) => passa(row, where)) ?? null,
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    };
    prisma.classicReview = { findMany: async () => [{ albumKey: album.key, rating: 5, comment: "de cabeceira" }] };
    // o primeiro disco voltou a tocar: inteiro num dia (as duas faixas), uma faixa no outro; a do Spotify e a do histórico são a mesma tocada
    const em = (dia: string, h: number) => Date.parse(`${dia}T${String(h).padStart(2, "0")}:00:00Z`) / 1000;
    prisma.classicVolta = { findMany: async () => [{ albumKey: album.key, ouvidas: [{ i: 0, at: em("2026-12-01", 10) }, { i: 1, at: em("2026-12-01", 11) }, { i: 0, at: em("2026-12-05", 9) }], spotify: [{ i: 0, at: em("2026-12-05", 9) + 20 }] }] };
    prisma.listeningEvent = { findMany: async () => [] };
    prisma.providerConnection = { findUnique: async () => null };
    return new ClassicsService({} as never);
  };
  const fechou = { heard: 2, total: 2, last: 1, breaks: 0, complete: true, tacada: true };

  it("cada disco aparece uma vez, com o melhor estado, a crítica e o último dia em que saiu", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const service = await monta([
      linha({ id: "a1", dayKey: "2026-11-02", result: fechou }),
      linha({ id: "b1", dayKey: "2026-11-03", albumKey: outro.key, edition: edicao(outro), result: { heard: 1, total: 2, last: 0, breaks: 0, complete: false, tacada: false } }),
      // o primeiro voltou na repescagem e ficou na banca: o estado que vale é o melhor
      linha({ id: "a2", dayKey: ontem, result: { heard: 0, total: 2, last: -1, breaks: 0, complete: false, tacada: false } }),
      linha({ id: "c1", dayKey: "2026-12-10", albumKey: terceiro.key, edition: edicao(terceiro) }),
    ]);
    const { hoje, discos } = await service.estante("u1", agora);
    expect(hoje).toBe("2026-12-10");
    expect(new Set(discos.map((d) => d.key)).size).toBe(discos.length);
    expect(discos.find((d) => d.key === album.key)).toMatchObject({ state: "tacada", rating: 5, comment: "de cabeceira", minutes: 10, lugar: "estante", dia: { dayKey: ontem, slot: 0 } });
    expect(discos.find((d) => d.key === outro.key)).toMatchObject({ state: { heard: 1, total: 2 }, rating: null, lugar: "estante", voltas: null });
    // as voltas: dois dias, um deles inteiro; a tocada que veio pelos dois lados conta uma vez
    expect(discos.find((d) => d.key === album.key)?.voltas).toEqual({ dias: 2, inteiras: 1, faixas: 3, ultima: "2026-12-05" });
    expect(discos.find((d) => d.key === terceiro.key)).toMatchObject({ lugar: "hoje", dia: { dayKey: "2026-12-10" } });
    // pro encarte que abre na mão: as faixas da edição que saiu e a linha do catálogo
    expect(discos.find((d) => d.key === album.key)).toMatchObject({ faixas, why: album.why });
    vi.unstubAllEnvs();
  });
  it("da fila só aparece o disco de amanhã, ainda lacrado; o resto é surpresa", async () => {
    vi.stubEnv("LISTENBRAINZ_USERNAME", "");
    const rows = [linha({ dayKey: "2026-12-10", nextGenre: "rock" })];
    const service = await monta(rows);
    const fila = (await service.estante("u1", agora)).discos.filter((d) => d.lugar === "fila");
    expect(fila).toHaveLength(1);
    expect(fila[0].key).toBe(proximoDiscoAntigo([{ albumKey: album.key, dayKey: "2026-12-10", heard: null }], "rock", album.genre, "2026-12-10").key);
    expect(fila.every((d) => d.state === null && d.dia === null && d.faixas === null && d.key !== album.key)).toBe(true);
    vi.unstubAllEnvs();
  });
  it("a sala toca de novo um disco que já passou; o futuro não abre", async () => {
    const service = await monta([linha({ id: "a1", dayKey: "2026-11-02", result: fechou }), linha({ id: "c1", dayKey: "2026-12-10", albumKey: outro.key, edition: edicao(outro), spotify: { ...spotify, uri: "spotify:album:b", url: "https://open.spotify.com/album/b" } })]);
    expect(await service.discoNoSpotify("u1", 0, agora, "2026-11-02")).toMatchObject({ uri: "spotify:album:a", faixas: ["Faixa A", "Faixa B"] });
    expect(await service.discoNoSpotify("u1", undefined, agora)).toMatchObject({ uri: "spotify:album:b" });
    expect(await service.discoNoSpotify("u1", 0, agora, "2026-12-11")).toBeNull();
    expect(await service.discoNoSpotify("u1", 0, agora, "2026-02-31")).toBeNull();
  });
});

describe("a data pedida ao calendário", () => {
  it("só aceita dia que existe", () => {
    expect(isDayKey("2026-12-09")).toBe(true);
    expect(isDayKey("2028-02-29")).toBe(true);
    expect(isDayKey("2026-02-31")).toBe(false);
    expect(isDayKey("2027-02-29")).toBe(false);
    expect(isDayKey("2026-04-31")).toBe(false);
    expect(isDayKey("2026-13-01")).toBe(false);
  });
});

describe("na visita", () => {
  // 12h de atraso: às 20h, a visita sabe o que tocou até as 8h
  const hoje = "2026-12-10", ontem = "2026-12-09", agora = new Date(`${hoje}T20:00:00Z`);
  const [album, outro] = CLASSICS;
  const edicao = (disco: typeof album) => ({ collectionId: disco.key, albumName: disco.title, artistName: disco.artist, artworkUrl: null, sourceUrl: null, tracks: [{ name: "Faixa A", durationSec: 300 }, { name: "Faixa B", durationSec: 300 }] });
  const s = (iso: string) => Date.parse(iso) / 1000;
  const linha = (over: Record<string, unknown> = {}) => ({ id: "d0", userId: "u1", dayKey: hoje, slot: 0, timezone: "UTC", albumKey: album.key, genre: "mistura", nextGenre: null, anunciado: null, pulado: null, devolvido: false, edition: edicao(album), spotify: null, story: null, result: null, createdAt: new Date(`${hoje}T05:00:00Z`), updatedAt: agora, ...over });
  const monta = async (rows: Array<ReturnType<typeof linha>>, ouvidas: Array<{ track: string; at: string; artist?: string }> = [], voltas: unknown[] = []) => {
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: Record<string, unknown> };
    // qualquer escrita derruba o teste
    const leitura = (metodos: Record<string, unknown>) => new Proxy(metodos, { get: (alvo, nome: string) => alvo[nome] ?? (() => { throw new Error(`a visita chamou ${nome}`); }) });
    type Filtro = { dayKey?: string | { lt?: string; gte?: string; lte?: string } };
    const passa = (row: ReturnType<typeof linha>, { dayKey: f }: Filtro = {}) => f === undefined || (typeof f === "string" ? row.dayKey === f : (!f.lt || row.dayKey < f.lt) && (!f.gte || row.dayKey >= f.gte) && (!f.lte || row.dayKey <= f.lte));
    prisma.user = leitura({ findUnique: async () => ({ timezone: "UTC", classicCadernos: [] }) });
    prisma.classicDay = leitura({ findMany: async ({ where }: { where?: Filtro } = {}) => rows.filter((row) => passa(row, where)), findFirst: async () => rows[0] ?? null, count: async ({ where }: { where?: Filtro } = {}) => rows.filter((row) => passa(row, where)).length });
    for (const tabela of ["classicReview", "classicRevisita", "classicFavorita"]) prisma[tabela] = leitura({ findMany: async () => [] });
    prisma.classicVolta = leitura({ findMany: async () => voltas });
    prisma.listeningEvent = leitura({ findMany: async ({ where }: { where: { playedAt: { gte: Date; lt: Date } } }) => ouvidas.filter((o) => new Date(o.at) >= where.playedAt.gte && new Date(o.at) < where.playedAt.lt).map((o) => ({ rawArtistName: o.artist ?? album.artist, rawTrackName: o.track, playedAt: new Date(o.at) })) });
    prisma.providerConnection = leitura({});
    const nada = () => { throw new Error("a visita chamou um provedor"); };
    return new ClassicsService({ searchEditions: nada, lookupEdition: nada } as never, { catalogo: () => true, conta: nada, recentes: nada, agora: nada, procurar: nada, guardado: nada } as never, false);
  };

  it("lê a folha sem gravar nada e sem contar as últimas horas", async () => {
    const service = await monta([linha({ spotify: { albumId: null, uri: null, url: null, ouvidas: [{ i: 1, at: s(`${hoje}T19:00:00Z`) }], procurado: true } })], [{ track: "Faixa A", at: `${hoje}T07:00:00Z` }, { track: "Faixa B", at: `${hoje}T18:00:00Z` }]);
    const folha = await service.view("u1", agora);
    expect(folha.today).toMatchObject({ dayKey: hoje, playing: null });
    expect(folha.today.progress.heard).toEqual([0]);
    expect(folha.today.progress.complete).toBe(false);
  });
  it("se o dono ainda não abriu o jornal de hoje, lê a última edição, sem tirar a de hoje", async () => {
    const fechou = { heard: 2, total: 2, last: 1, breaks: 0, complete: true, tacada: true, contagem: 3 };
    const service = await monta([linha({ dayKey: "2026-12-08", result: fechou })], [{ track: "Faixa A", at: "2026-12-08T10:00:00Z" }, { track: "Faixa B", at: "2026-12-08T10:05:00Z" }]);
    const folha = await service.view("u1", agora);
    expect(folha.today.dayKey).toBe("2026-12-08");
    expect(folha.month.hoje).toBe("2026-12-08");
    expect(folha.today.progress.complete).toBe(true);
    expect(folha.today.headline.chapeu).not.toBe("hoje nas bancas");
  });
  it("depois de dias sem abrir, procura as voltas desde a última folha, não só na última semana", async () => {
    const service = await monta([linha({ id: "a", dayKey: "2026-11-20", result: { heard: 0, total: 2, last: -1, breaks: 0, complete: false, tacada: false } }), linha({ id: "b", dayKey: "2026-11-25", albumKey: outro.key, edition: edicao(outro) }), linha({ id: "c", albumKey: CLASSICS[2].key, edition: edicao(CLASSICS[2]) })]);
    const { prisma } = (await import("@/lib/db/prisma")) as unknown as { prisma: { listeningEvent: { findMany: (query: { where: { playedAt: { gte: Date } } }) => Promise<unknown[]> } } };
    const desde: string[] = [];
    prisma.listeningEvent = { findMany: async ({ where }) => { desde.push(where.playedAt.gte.toISOString()); return []; } };
    await service.view("u1", agora);
    expect(desde.sort()[0].slice(0, 10)).toBe("2026-11-25");
  });
  it("sem edição nenhuma, não abre a primeira", async () => {
    const { SemEdicao } = await import("./classics-service");
    await expect((await monta([])).view("u1", agora)).rejects.toBeInstanceOf(SemEdicao);
  });
  it("a 2ª edição que acabou de sair não aparece, nem o placar que ela congelou", async () => {
    const fechou = { heard: 2, total: 2, last: 1, breaks: 0, complete: true, tacada: true };
    const rows = [linha({ result: fechou }), linha({ id: "d1", slot: 1, albumKey: outro.key, edition: edicao(outro), createdAt: new Date(`${hoje}T19:00:00Z`) })];
    const service = await monta(rows, [{ track: "Faixa A", at: `${hoje}T18:00:00Z` }]);
    const folha = await service.view("u1", agora);
    expect(folha.today.slot).toBe(0);
    expect(folha.today.progress.heard).toEqual([]);
    expect((await service.month("u1", "2026-12", agora)).days[0]).toMatchObject({ state: null, segunda: false });
    expect((await service.estante("u1", agora)).discos.find((d) => d.key === album.key)?.state).toBeNull();
    // passadas as horas, a visita lê as duas
    expect((await service.view("u1", new Date("2026-12-11T08:00:00Z"))).today).toMatchObject({ dayKey: hoje, slot: 1 });
  });
  it("a edição de ontem e as voltas também param horas atrás", async () => {
    const volta = { albumKey: album.key, ouvidas: [{ i: 0, at: s(`${hoje}T07:30:00Z`) }, { i: 1, at: s(`${hoje}T19:30:00Z`) }], spotify: [] };
    const service = await monta([linha({ dayKey: ontem })], [{ track: "Faixa A", at: `${ontem}T10:00:00Z` }], [volta]);
    const [dia] = await service.day("u1", ontem, agora);
    expect(dia.progress.heard).toEqual([0]);
    expect(dia.depois?.faixas).toEqual([0]);
  });
  it("a folha sai sem a conta do Spotify do dono e sem o que toca agora", async () => {
    const port = { catalogo: () => false, conta: vi.fn(async () => "conta" as const), recentes: vi.fn(), agora: vi.fn(), procurar: vi.fn(), guardado: vi.fn() };
    const visita = new ClassicsService({} as never, port as never, false);
    expect(await visita.contaSpotify("u1")).toBeNull();
    expect(await visita.noAr("u1")).toBeNull();
    expect(port.conta).not.toHaveBeenCalled();
    expect(port.agora).not.toHaveBeenCalled();
    expect(await new ClassicsService({} as never, port as never).contaSpotify("u1")).toBe("conta");
  });
});
