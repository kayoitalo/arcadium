import { Prisma } from "@prisma/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/*
 * O Clássico do amigo convidado, contra um banco em memória: a conta dele,
 * os cadernos do guia, o "ouvi" marcado à mão e nenhum provedor por conta dele.
 */
type Linha = Record<string, unknown> & { id: string };
const db = vi.hoisted(() => ({ tabelas: {} as Record<string, Linha[]> }));
const provedores = vi.hoisted(() => ({ historico: vi.fn(), agora: vi.fn() }));

/** O pedaço do `where` do Prisma que o Clássico usa. */
function bate(row: Linha, where: Record<string, unknown> = {}): boolean {
  return Object.entries(where).every(([key, cond]) => {
    if (key === "NOT") return !bate(row, cond as Record<string, unknown>);
    if (key.includes("_")) return bate(row, cond as Record<string, unknown>); // chave composta: userId_dayKey_slot
    const value = row[key];
    if (cond && typeof cond === "object" && !(cond instanceof Date)) {
      const c = cond as Record<string, unknown>;
      if ("equals" in c) return c.equals === Prisma.DbNull ? value === null || value === undefined : value === c.equals;
      if ("in" in c) return (c.in as unknown[]).includes(value);
      if ("notIn" in c) return value !== null && !(c.notIn as unknown[]).includes(value);
      const v = value instanceof Date ? value.getTime() : (value as number | string);
      const n = (x: unknown) => (x instanceof Date ? x.getTime() : (x as number | string));
      return (!("lt" in c) || v < n(c.lt)) && (!("lte" in c) || v <= n(c.lte)) && (!("gte" in c) || v >= n(c.gte)) && (!("gt" in c) || v > n(c.gt));
    }
    return value === cond;
  });
}
const ordena = (rows: Linha[], orderBy?: unknown) => {
  const regras = (Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : []) as Array<Record<string, "asc" | "desc">>;
  return [...rows].sort((x, y) => { for (const regra of regras) for (const [k, dir] of Object.entries(regra)) { const a = x[k] as string, b = y[k] as string; if (a !== b) return (a < b ? -1 : 1) * (dir === "desc" ? -1 : 1); } return 0; });
};
function tabela(nome: string) {
  const rows = () => (db.tabelas[nome] ??= []);
  let seq = 0;
  return {
    findMany: async ({ where, orderBy }: { where?: Record<string, unknown>; orderBy?: unknown } = {}) => ordena(rows().filter((row) => bate(row, where)), orderBy),
    findFirst: async ({ where, orderBy }: { where?: Record<string, unknown>; orderBy?: unknown } = {}) => ordena(rows().filter((row) => bate(row, where)), orderBy)[0] ?? null,
    findUnique: async ({ where }: { where: Record<string, unknown> }) => rows().find((row) => bate(row, where)) ?? null,
    findUniqueOrThrow: async ({ where }: { where: Record<string, unknown> }) => rows().find((row) => bate(row, where))!,
    count: async ({ where }: { where?: Record<string, unknown> } = {}) => rows().filter((row) => bate(row, where)).length,
    create: async ({ data }: { data: Record<string, unknown> }) => { const row = { id: `${nome}-${++seq}`, result: null, edition: null, spotify: null, createdAt: new Date(), updatedAt: new Date(), ...data } as Linha; rows().push(row); return row; },
    createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => { for (const item of data) rows().push({ id: `${nome}-${++seq}`, createdAt: new Date(), ...item } as Linha); return { count: data.length }; },
    update: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => { const row = rows().find((r) => bate(r, where))!; Object.assign(row, data, { updatedAt: new Date() }); return row; },
    updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => { const hit = rows().filter((r) => bate(r, where)); for (const row of hit) Object.assign(row, data, { updatedAt: new Date(Date.now() + 1) }); return { count: hit.length }; },
    deleteMany: async ({ where }: { where: Record<string, unknown> }) => { const antes = rows().length; db.tabelas[nome] = rows().filter((r) => !bate(r, where)); return { count: antes - db.tabelas[nome].length }; },
    upsert: async () => ({}),
  };
}

vi.mock("@/lib/db/prisma", () => ({
  prisma: new Proxy({} as Record<string, unknown>, {
    get: (alvo, nome: string) => {
      if (nome === "$transaction") return async (ops: Array<Promise<unknown>>) => Promise.all(ops);
      // o histórico de escuta do banco é do dono: o amigo nunca lê dele
      if (nome === "listeningEvent") return { findMany: async () => { throw new Error("o amigo leu o histórico de escuta"); } };
      return (alvo[nome] ??= tabela(nome));
    },
  }),
}));
vi.mock("@/modules/listening/application/history-source", () => ({
  activeHistorySource: () => ({ provider: "listenbrainz", username: "dono-no-listenbrainz" }),
  historyProvider: () => ({ fetchListens: provedores.historico }),
}));
vi.mock("@/modules/listening/application/now-playing", () => ({ loadNowPlaying: provedores.agora }));

const { ClassicsService, horariosDasMarcas } = await import("./classics-service");
const { noCaderno, pickAlbum, sortear } = await import("../domain/selecao");
const { CLASSICS } = await import("../domain/catalog");
const { cadernosValidos, guia, ORDEM_DO_GUIA } = await import("../domain/guia");

const dia = "2026-12-10", agora = new Date(`${dia}T15:00:00Z`);
const amigo = "guest", dono = "owner";
const naoChama = () => { throw new Error("o amigo chamou um provedor"); };
const spotifyPort = { catalogo: vi.fn(() => true), conta: vi.fn(async () => "conta" as const), recentes: vi.fn(naoChama), agora: vi.fn(naoChama), procurar: vi.fn(naoChama), guardado: vi.fn(naoChama) };
const catalogo = { searchEditions: vi.fn(async () => []), artistEditions: vi.fn(async () => []), lookupEdition: vi.fn(async () => null) };
const servicoDoAmigo = () => new ClassicsService(catalogo as never, spotifyPort as never, false, true);

beforeEach(() => {
  vi.clearAllMocks();
  db.tabelas = { user: [{ id: amigo, timezone: "UTC", classicCadernos: ["rock"] }, { id: dono, timezone: "UTC", classicCadernos: [] }] };
});
afterEach(() => vi.useRealTimers());

const primeiroRock = CLASSICS.find((album) => album.genre === "rock")!;
const edicao = (album = primeiroRock) => ({ collectionId: "1", albumName: album.title, artistName: album.artist, artworkUrl: null, sourceUrl: null,
  tracks: [{ name: "Faixa A", durationSec: 200 }, { name: "Faixa B", durationSec: 300 }, { name: "Faixa C", durationSec: 100 }] });

describe("os cadernos do amigo", () => {
  it("a mistura sorteia só entre os cadernos escolhidos, na mesma ordem da estante do dono", () => {
    const soRock = pickAlbum("mistura", [], null, dia, ["rock"]);
    expect(soRock.key).toBe(primeiroRock.key);
    const dois = pickAlbum("mistura", [], "rock", dia, ["rock", "soul"]);
    expect(dois.genre).toBe("soul");
    expect(dois.key).toBe(CLASSICS.find((album) => album.genre === "soul")!.key);
  });
  it("um caderno que ficou de fora vira mistura dos escolhidos; sem escolha, vale tudo", () => {
    expect(noCaderno("metal", ["rock"])).toBe("mistura");
    expect(noCaderno("metal", [])).toBe("metal");
    expect(pickAlbum("metal", [], null, dia, ["folk"]).genre).toBe("folk");
    expect(sortear("metal", new Set(), () => 0, ["jazz"])?.genre).toBe("jazz");
  });
  it("o guia cobre todos os cadernos, uma vez, com os primeiros discos de cada um", () => {
    expect(new Set(ORDEM_DO_GUIA).size).toBe(10);
    const cadernos = guia();
    expect(cadernos.map((c) => c.ordem)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const caderno of cadernos) {
      expect(caderno.discos).toBeGreaterThan(0);
      expect(caderno.primeiros[0].key).toBe(CLASSICS.find((album) => album.genre === caderno.genre)!.key);
    }
    expect(cadernosValidos(["jazz", "mistura", "rock", "rock", "nada"])).toEqual(["rock", "jazz"]);
  });
});

describe("o ouvi marcado à mão", () => {
  it("várias de uma vez entram emendadas e terminam agora; sem caber, vão em fila depois do que já contou", () => {
    expect(horariosDasMarcas([200, 300, 100], 1_000_000, 0)).toEqual([500_000, 700_000, 1_000_000]);
    expect(horariosDasMarcas([200, 300], 1_000_000, 900_000)).toEqual([900_000, 1_000_000]);
    expect(horariosDasMarcas([200, 300], 1_000_000, 990_000)).toEqual([990_000, 1_000_000]);
  });
});

describe("a folha do amigo", () => {
  it("abre na conta dele, com a edição guardada da jornada do dono, sem catálogo, sem Spotify e sem histórico", async () => {
    vi.useFakeTimers({ now: agora, toFake: ["Date"] });
    // o dono já recebeu esse disco: a edição e o endereço do disco no Spotify estão guardados, com as ouvidas dele
    db.tabelas.classicDay = [{ id: "do-dono", userId: dono, dayKey: "2026-11-01", slot: 0, timezone: "UTC", albumKey: primeiroRock.key, genre: "rock", nextGenre: null, edition: edicao(), result: null, createdAt: agora, updatedAt: agora,
      spotify: { albumId: "sp", uri: "spotify:album:sp", url: "https://open.spotify.com/album/sp", procurado: true, ouvidas: [{ i: 0, at: 1 }] } }];
    const view = await servicoDoAmigo().view(amigo, agora);
    expect(view.today.album.key).toBe(primeiroRock.key);
    expect(view.today.edition?.tracks).toHaveLength(3);
    expect(view.today.spotify).toEqual({ uri: "spotify:album:sp", url: "https://open.spotify.com/album/sp", saved: null });
    expect(view.spotify).toBeNull();
    expect(view.cadernos).toEqual(["rock"]);
    const doAmigo = db.tabelas.classicDay.find((row) => row.userId === amigo)!;
    expect((doAmigo.spotify as { ouvidas: unknown[] }).ouvidas).toEqual([]);
    // a linha do dono ficou como estava
    expect(db.tabelas.classicDay.filter((row) => row.userId === dono)).toHaveLength(1);
    expect(catalogo.searchEditions).not.toHaveBeenCalled();
    expect(spotifyPort.conta).not.toHaveBeenCalled();
    expect(spotifyPort.procurar).not.toHaveBeenCalled();
    expect(provedores.historico).not.toHaveBeenCalled();
    expect(provedores.agora).not.toHaveBeenCalled();
  });
  it("sem edição guardada, vai ao catálogo que a rota passou (o de teto por convite)", async () => {
    vi.useFakeTimers({ now: agora, toFake: ["Date"] });
    await servicoDoAmigo().view(amigo, agora);
    expect(catalogo.searchEditions).toHaveBeenCalled();
  });
  it("marca uma faixa, depois o resto de uma vez, e a folha conta o disco inteiro; desmarcar tira", async () => {
    vi.useFakeTimers({ now: agora, toFake: ["Date"] });
    db.tabelas.classicDay = [{ id: "hoje", userId: amigo, dayKey: dia, slot: 0, timezone: "UTC", albumKey: primeiroRock.key, genre: "rock", nextGenre: null, edition: edicao(), result: null, spotify: null, createdAt: agora, updatedAt: agora }];
    const servico = servicoDoAmigo();
    expect(await servico.marcar(amigo, [0], true, new Date(`${dia}T12:00:00Z`))).toBe(true);
    expect((await servico.view(amigo, agora)).today.progress.heard).toEqual([0]);
    expect(await servico.marcar(amigo, [1, 2], true, agora)).toBe(true);
    const inteiro = await servico.view(amigo, agora);
    expect(inteiro.today.progress.complete).toBe(true);
    expect(db.tabelas.classicMarca.every((marca) => marca.userId === amigo)).toBe(true);
    expect(await servico.marcar(amigo, [2], false, agora)).toBe(true);
    expect((await servico.view(amigo, agora)).today.progress.heard).toEqual([0, 1]);
    // faixa que o disco não tem não marca nada
    expect(await servico.marcar(amigo, [9], true, agora)).toBe(false);
  });
  it("ouvi inteiro de uma vez é o disco de uma tacada", async () => {
    vi.useFakeTimers({ now: agora, toFake: ["Date"] });
    db.tabelas.classicDay = [{ id: "hoje", userId: amigo, dayKey: dia, slot: 0, timezone: "UTC", albumKey: primeiroRock.key, genre: "rock", nextGenre: null, edition: edicao(), result: null, spotify: null, createdAt: agora, updatedAt: agora }];
    const servico = servicoDoAmigo();
    await servico.marcar(amigo, [0, 1, 2], true, agora);
    expect((await servico.view(amigo, agora)).today.progress.tacada).toBe(true);
  });
  it("o dia que passou fecha com o que ele marcou, sem esperar provedor", async () => {
    vi.useFakeTimers({ now: agora, toFake: ["Date"] });
    const ontem = "2026-12-09";
    db.tabelas.classicDay = [{ id: "ontem", userId: amigo, dayKey: ontem, slot: 0, timezone: "UTC", albumKey: primeiroRock.key, genre: "rock", nextGenre: null, edition: edicao(), result: null, spotify: null, createdAt: agora, updatedAt: agora }];
    db.tabelas.classicMarca = [{ id: "m1", userId: amigo, albumKey: primeiroRock.key, faixa: 0, nome: "Faixa A", artista: primeiroRock.artist, at: new Date(`${ontem}T20:00:00Z`) }];
    await servicoDoAmigo().view(amigo, agora);
    expect(db.tabelas.classicDay.find((row) => row.id === "ontem")!.result).toMatchObject({ heard: 1, total: 3 });
  });
  it("não pede pra amanhã um caderno que ele deixou de fora", async () => {
    vi.useFakeTimers({ now: agora, toFake: ["Date"] });
    db.tabelas.classicDay = [{ id: "hoje", userId: amigo, dayKey: dia, slot: 0, timezone: "UTC", albumKey: primeiroRock.key, genre: "rock", nextGenre: null, edition: edicao(), result: null, spotify: null, createdAt: agora, updatedAt: agora }];
    expect(await servicoDoAmigo().chooseGenre(amigo, "metal")).toBe(false);
    expect(await servicoDoAmigo().chooseGenre(amigo, "rock")).toBe(true);
    expect(db.tabelas.classicDay[0].nextGenre).toBe("rock");
  });
});
