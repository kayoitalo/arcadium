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
    if (cond === null) return value === null || value === undefined;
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
/** O JSON nulo do Prisma volta do banco como null. */
const doBanco = (data: Record<string, unknown>) => Object.fromEntries(Object.entries(data).map(([k, v]) => [k, v === Prisma.DbNull ? null : v]));
function tabela(nome: string) {
  const rows = () => (db.tabelas[nome] ??= []);
  let seq = 0;
  return {
    findMany: async ({ where, orderBy }: { where?: Record<string, unknown>; orderBy?: unknown } = {}) => ordena(rows().filter((row) => bate(row, where)), orderBy),
    findFirst: async ({ where, orderBy }: { where?: Record<string, unknown>; orderBy?: unknown } = {}) => ordena(rows().filter((row) => bate(row, where)), orderBy)[0] ?? null,
    findUnique: async ({ where }: { where: Record<string, unknown> }) => { const row = rows().find((row) => bate(row, where)); return row ? { ...row } : null; },
    findUniqueOrThrow: async ({ where }: { where: Record<string, unknown> }) => rows().find((row) => bate(row, where))!,
    count: async ({ where }: { where?: Record<string, unknown> } = {}) => rows().filter((row) => bate(row, where)).length,
    create: async ({ data }: { data: Record<string, unknown> }) => { const row = { id: `${nome}-${++seq}`, slot: 0, nextGenre: null, anunciado: null, pulado: null, result: null, edition: null, spotify: null, createdAt: new Date(), updatedAt: new Date(), ...data } as Linha; rows().push(row); return row; },
    createMany: async ({ data }: { data: Array<Record<string, unknown>> }) => { for (const item of data) rows().push({ id: `${nome}-${++seq}`, createdAt: new Date(), ...item } as Linha); return { count: data.length }; },
    update: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => { const row = rows().find((r) => bate(r, where))!; Object.assign(row, doBanco(data), { updatedAt: new Date() }); return row; },
    updateMany: async ({ where, data }: { where: Record<string, unknown>; data: Record<string, unknown> }) => { const hit = rows().filter((r) => bate(r, where)); for (const row of hit) Object.assign(row, doBanco(data), { updatedAt: new Date(Date.now() + 1) }); return { count: hit.length }; },
    deleteMany: async ({ where }: { where: Record<string, unknown> }) => { const antes = rows().length; db.tabelas[nome] = rows().filter((r) => !bate(r, where)); return { count: antes - db.tabelas[nome].length }; },
    upsert: async ({ where, create, update }: { where: Record<string, unknown>; create: Record<string, unknown>; update: Record<string, unknown> }) => {
      const row = rows().find((r) => bate(r, where));
      if (row) return Object.assign(row, nome === "authRateLimit" ? { attempts: (row.attempts as number) + 1 } : doBanco(update));
      const nova = { id: `${nome}-${++seq}`, attempts: 1, ...create } as Linha; rows().push(nova); return nova;
    },
  };
}

vi.mock("@/lib/db/prisma", () => ({
  prisma: new Proxy({} as Record<string, unknown>, {
    get: (alvo, nome: string) => {
      if (nome === "$transaction") return async (ops: Array<Promise<unknown>> | ((tx: unknown) => unknown)) => (typeof ops === "function" ? ops(new Proxy({}, { get: (_, t: string) => (alvo[t] ??= tabela(t)) })) : Promise.all(ops));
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
const { spotifyDoAmigo } = await import("./amigos");
const { noCaderno, pickAlbum, sortear } = await import("../domain/selecao");
const { CLASSICS } = await import("../domain/catalog");
const { cadernosValidos, guia, ORDEM_DO_GUIA } = await import("../domain/guia");

const dia = "2026-12-10", agora = new Date(`${dia}T15:00:00Z`);
const amigo = "guest", dono = "owner";
const naoChama = () => { throw new Error("o amigo chamou um provedor"); };
const spotifyPort = { catalogo: vi.fn(() => false), conta: vi.fn(async () => "conta" as const), recentes: vi.fn(naoChama), agora: vi.fn(naoChama), procurar: vi.fn(naoChama), guardado: vi.fn(naoChama) };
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
  it("a mistura sorteia só entre os cadernos escolhidos, e cada um começa pelo primeiro da estante", () => {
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
    expect(sortear("metal", [], { todayKey: dia, cadernos: ["jazz"], random: () => 0 })?.genre).toBe("jazz");
  });
  it("o guia cobre todos os cadernos, uma vez, com artistas que estão nele e nunca os três primeiros discos", () => {
    expect(new Set(ORDEM_DO_GUIA).size).toBe(10);
    const cadernos = guia();
    expect(cadernos.map((c) => c.ordem)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const caderno of cadernos) {
      expect(caderno.discos).toBeGreaterThan(0);
      const artistas = CLASSICS.filter((album) => album.genre === caderno.genre).map((album) => album.artist);
      expect(caderno.referencias).toHaveLength(3);
      for (const nome of caderno.referencias) {
        expect(artistas, `${nome} em ${caderno.label}`).toContain(nome);
        expect(artistas.slice(0, 3), `${nome} sai logo em ${caderno.label}`).not.toContain(nome);
      }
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
  it("um dia que passou sem as faixas ganha a edição e volta pra conta com o que foi marcado", async () => {
    const ontem = "2026-12-09";
    db.tabelas.classicDay = [{ id: "ontem", userId: amigo, dayKey: ontem, slot: 0, timezone: "UTC", albumKey: primeiroRock.key, genre: "rock", nextGenre: null, anunciado: null, pulado: null, spotify: null, createdAt: new Date(`${ontem}T10:00:00Z`), updatedAt: new Date(), edition: null,
      result: { heard: 0, total: 0, last: -1, breaks: 0, complete: false, tacada: false } }];
    db.tabelas.classicMarca = [{ id: "m1", userId: amigo, albumKey: primeiroRock.key, faixa: 0, nome: "Faixa A", artista: primeiroRock.artist, at: new Date(`${ontem}T12:00:00Z`), createdAt: new Date() }];
    // abrir a folha não vai atrás das faixas de um dia que passou: quem vai é a rotina
    await servicoDoAmigo().view(amigo, agora);
    expect(db.tabelas.classicDay[0]).toMatchObject({ edition: null, result: { total: 0 } });
    // a rotina acha a edição (aqui, a guardada de outra jornada) e a próxima folha conta de novo
    db.tabelas.classicDay.push({ id: "do-dono", userId: dono, dayKey: "2026-12-01", slot: 0, timezone: "UTC", albumKey: primeiroRock.key, genre: "rock", nextGenre: null, anunciado: null, pulado: null, spotify: null, createdAt: new Date(), updatedAt: new Date(), edition: edicao(), result: null });
    expect(await servicoDoAmigo().completarDias(3, agora)).toEqual({ completados: 1 });
    expect(db.tabelas.classicDay[0]).toMatchObject({ edition: { collectionId: "1" }, result: null });
    await servicoDoAmigo().view(amigo, agora);
    expect(db.tabelas.classicDay[0]).toMatchObject({ edition: { collectionId: "1" }, result: { heard: 1, total: 3 } });
  });
  it("a folha dobrada conta o mesmo que a inteira, e não abre o dia", async () => {
    vi.useFakeTimers({ now: agora, toFake: ["Date"] });
    // nada saiu hoje: quem tira a edição é a folha
    expect(await servicoDoAmigo().chamada(amigo, agora)).toBeNull();
    expect(db.tabelas.classicDay ?? []).toEqual([]);
    db.tabelas.classicDay = [{ id: "hoje", userId: amigo, dayKey: dia, slot: 0, timezone: "UTC", albumKey: primeiroRock.key, genre: "rock", nextGenre: null, anunciado: null, pulado: null, edition: edicao(), result: null, spotify: null, createdAt: agora, updatedAt: agora }];
    db.tabelas.classicMarca = [{ id: "m1", userId: amigo, albumKey: primeiroRock.key, faixa: 0, nome: "Faixa A", artista: primeiroRock.artist, at: new Date(`${dia}T12:00:00Z`), createdAt: new Date() }];
    const dobrada = await servicoDoAmigo().chamada(amigo, agora);
    const { today } = await servicoDoAmigo().view(amigo, agora);
    expect(dobrada).toMatchObject({ title: primeiroRock.title, ouvidas: 1, total: 3, inteiro: false });
    expect(dobrada).toMatchObject({ h: today.headline.h, chapeu: today.headline.chapeu, ouvidas: today.progress.heard.length });
  });
  it("não pede pra amanhã um caderno que ele deixou de fora", async () => {
    vi.useFakeTimers({ now: agora, toFake: ["Date"] });
    db.tabelas.classicDay = [{ id: "hoje", userId: amigo, dayKey: dia, slot: 0, timezone: "UTC", albumKey: primeiroRock.key, genre: "rock", nextGenre: null, edition: edicao(), result: null, spotify: null, createdAt: agora, updatedAt: agora }];
    expect(await servicoDoAmigo().chooseGenre(amigo, "metal")).toBe(false);
    expect(await servicoDoAmigo().chooseGenre(amigo, "rock")).toBe(true);
    expect(db.tabelas.classicDay[0].nextGenre).toBe("rock");
  });
});

/*
 * O anúncio de amanhã, com o serviço de verdade contra o banco em memória. A
 * fila é a mesma pro dono e pro amigo; aqui é o amigo porque o "ouvi" fecha o
 * disco sem histórico de escuta.
 */
describe("o disco anunciado é o que sai", () => {
  const todos = [...ORDEM_DO_GUIA];
  const as = (dayKey: string) => new Date(`${dayKey}T15:00:00Z`);
  const doDia = (dayKey: string, slot = 0) => db.tabelas.classicDay.find((row) => row.userId === amigo && row.dayKey === dayKey && row.slot === slot)!;
  const abre = async (dayKey: string) => { vi.setSystemTime(as(dayKey)); return servicoDoAmigo().view(amigo, as(dayKey)); };
  const chave = (titulo: string) => CLASSICS.find((album) => album.title === titulo)!.key;
  beforeEach(() => {
    vi.useFakeTimers({ now: agora, toFake: ["Date"] });
    db.tabelas.user[0].classicCadernos = todos;
    db.tabelas.classicDay = [];
  });

  it("no dia seguinte, e também depois de dias sem abrir, quando a repescagem já estaria na vez", async () => {
    const hoje = await abre("2026-12-10");
    const amanha = await abre("2026-12-11");
    expect(amanha.today.album.title).toBe(hoje.tomorrow.title);
    // ninguém ouviu nada: dez dias depois os dois já seriam repescagem, mas o prometido sai primeiro
    const volta = await abre("2026-12-21");
    expect(volta.today.album.title).toBe(amanha.tomorrow.title);
    expect(chave(volta.tomorrow.title)).toBe(hoje.today.album.key);
  });
  it("abrir a folha de novo não muda o anúncio", async () => {
    const primeira = await abre("2026-12-10");
    expect((await abre("2026-12-10")).tomorrow).toEqual(primeira.tomorrow);
  });
  it("o outro disco troca o de hoje, não o de amanhã; é um por dia, e o trocado descansa um mês", async () => {
    const antes = await abre("2026-12-10");
    expect(antes.today.podeTrocar).toBe(true);
    const servico = servicoDoAmigo();
    expect(await servico.shuffle(amigo, as("2026-12-10"), () => 0.4)).toBe(true);
    const depois = await abre("2026-12-10");
    expect(depois.today.album.key).not.toBe(antes.today.album.key);
    expect(depois.tomorrow).toEqual(antes.tomorrow);
    expect(doDia("2026-12-10").pulado).toBe(antes.today.album.key);
    expect(depois.today.podeTrocar).toBe(false);
    expect(await servico.shuffle(amigo, as("2026-12-10"), () => 0.9)).toBe(false);
    expect((await abre("2026-12-11")).today.album.title).toBe(antes.tomorrow.title);
  });
  it("trocar o caderno de amanhã muda o anúncio, e voltar traz o mesmo disco", async () => {
    const mistura = await abre("2026-12-10");
    const servico = servicoDoAmigo();
    await servico.chooseGenre(amigo, "metal");
    const metal = await abre("2026-12-10");
    expect(metal.tomorrow.genre).toBe("metal");
    await servico.chooseGenre(amigo, "jazz");
    await servico.chooseGenre(amigo, "metal");
    expect((await abre("2026-12-10")).tomorrow).toEqual(metal.tomorrow);
    await servico.chooseGenre(amigo, "mistura");
    expect((await abre("2026-12-10")).tomorrow).toEqual(mistura.tomorrow);
    await servico.chooseGenre(amigo, "metal");
    expect((await abre("2026-12-11")).today.album.title).toBe(metal.tomorrow.title);
  });
  it("a 2ª edição puxa o anunciado, e anuncia outro pra amanhã", async () => {
    await abre("2026-12-10");
    doDia("2026-12-10").edition = edicao(CLASSICS.find((album) => album.key === doDia("2026-12-10").albumKey)!);
    const servico = servicoDoAmigo();
    await servico.marcar(amigo, [0, 1, 2], true, as("2026-12-10"));
    const fechou = await abre("2026-12-10");
    expect(await servico.segundaEdicao(amigo, as("2026-12-10"))).toBe(true);
    const segunda = await abre("2026-12-10");
    expect(segunda.today.slot).toBe(1);
    expect(segunda.today.album.title).toBe(fechou.tomorrow.title);
    expect(segunda.tomorrow.title).not.toBe(fechou.tomorrow.title);
    expect((await abre("2026-12-11")).today.album.title).toBe(segunda.tomorrow.title);
  });
  it("a edição de antes do anúncio guardado cumpre o que a folha dela mostrava, pela regra antiga", async () => {
    const linha = (dayKey: string, albumKey: string) => ({ id: dayKey, userId: amigo, dayKey, slot: 0, timezone: "UTC", albumKey, genre: "mistura", nextGenre: null, edition: null, result: null, spotify: null, createdAt: agora, updatedAt: agora });
    db.tabelas.classicDay = [linha("2026-12-09", "dark-side"), linha("2026-12-10", "black-sabbath")];
    // na volta antiga, rock e metal vinham primeiro e o próximo era o primeiro do pop
    const prometido = CLASSICS.find((album) => album.genre === "pop")!;
    expect((await abre("2026-12-10")).tomorrow.title).toBe(prometido.title);
    expect(doDia("2026-12-10").anunciado).toBe(prometido.key);
    const amanha = await abre("2026-12-11");
    expect(amanha.today.album.key).toBe(prometido.key);
    // daí em diante vale a fila nova: a volta de abertura segue o guia, e soul é o próximo
    expect(amanha.tomorrow.title).toBe(CLASSICS.find((album) => album.genre === "soul")!.title);
  });
  it("tirar no guia o caderno do anunciado escolhe outro; tirar um caderno qualquer não mexe nele", async () => {
    const antes = await abre("2026-12-10");
    const caderno = CLASSICS.find((album) => album.title === antes.tomorrow.title)!.genre;
    const outro = todos.find((genre) => genre !== caderno && genre !== CLASSICS.find((album) => album.key === antes.today.album.key)!.genre)!;
    db.tabelas.user[0].classicCadernos = todos.filter((genre) => genre !== outro);
    expect((await abre("2026-12-10")).tomorrow).toEqual(antes.tomorrow);
    db.tabelas.user[0].classicCadernos = todos.filter((genre) => genre !== caderno);
    const depois = await abre("2026-12-10");
    expect(CLASSICS.find((album) => album.title === depois.tomorrow.title)!.genre).not.toBe(caderno);
  });
  it("a estante mostra lacrado só o de amanhã", async () => {
    const folha = await abre("2026-12-10");
    const fila = (await servicoDoAmigo().estante(amigo, as("2026-12-10"))).discos.filter((disco) => disco.lugar === "fila");
    expect(fila.map((disco) => disco.title)).toEqual([folha.tomorrow.title]);
  });
});

describe("o disco que já passou, na mão do amigo", () => {
  const segunda = "2026-12-14", as = (dayKey: string, h = 15) => new Date(`${dayKey}T${String(h).padStart(2, "0")}:00:00Z`);
  const outroRock = CLASSICS.filter((album) => album.genre === "rock")[1];
  const linha = (over: Record<string, unknown>) => ({ userId: amigo, slot: 0, timezone: "UTC", genre: "rock", nextGenre: null, anunciado: null, pulado: null, devolvido: false, edition: edicao(), result: null, spotify: null, createdAt: agora, updatedAt: agora, ...over }) as unknown as Linha;
  const metade = { heard: 1, total: 3, last: 0, breaks: 0, intervalos: 0, complete: false, tacada: false, ouvidas: [0], contagem: 3 };
  beforeEach(() => {
    vi.useFakeTimers({ now: as(segunda), toFake: ["Date"] });
    db.tabelas.classicDay = [linha({ id: "domingo", dayKey: "2026-12-13", albumKey: primeiroRock.key, result: metade }), linha({ id: "hoje", dayKey: segunda, albumKey: outroRock.key, edition: edicao(outroRock) })];
  });

  it("terminar hoje o disco de ontem fecha ele na semana de hoje, com aviso discreto e o placar de ontem igual", async () => {
    const servico = servicoDoAmigo();
    expect((await servico.view(amigo, as(segunda))).season.semana.inteiros).toBe(0);
    expect(await servico.marcar(amigo, [1, 2], true, as(segunda), primeiroRock.key)).toBe(true);
    const folha = await servico.view(amigo, as(segunda));
    expect(folha.season).toMatchObject({ semana: { inteiros: 1 }, complete: 1 });
    expect(folha.voltas).toEqual([expect.objectContaining({ albumKey: primeiroRock.key, faixas: 2, fechou: { dia: "2026-12-13", comecado: true } })]);
    // o disco de hoje tem faixas com o mesmo nome: a volta não conta nele
    expect(folha.today.progress.heard).toEqual([]);
    expect(folha.today.headline.extra).toBe(false);
    expect(db.tabelas.classicDay.find((row) => row.id === "domingo")!.result).toEqual(metade);
    const [domingo] = await servico.day(amigo, "2026-12-13", as(segunda));
    expect(domingo).toMatchObject({ headline: { chapeu: "pela metade" }, depois: { faixas: [1, 2], hoje: [1, 2], fechouEm: segunda } });
    const naEstante = (await servico.estante(amigo, as(segunda))).discos.find((disco) => disco.key === primeiroRock.key);
    expect(naEstante).toMatchObject({ state: "inteiro", fechouEm: segunda });
  });
  it("desmarcar tira a volta de hoje, e o disco volta a faltar", async () => {
    const servico = servicoDoAmigo();
    await servico.marcar(amigo, [1, 2], true, as(segunda), primeiroRock.key);
    await servico.view(amigo, as(segunda));
    expect(await servico.marcar(amigo, [2], false, as(segunda), primeiroRock.key)).toBe(true);
    const folha = await servico.view(amigo, as(segunda));
    expect(folha.season.semana.inteiros).toBe(0);
    expect((await servico.day(amigo, "2026-12-13", as(segunda)))[0].depois).toEqual({ faixas: [1], hoje: [1], fechouEm: null });
  });
  it("não marca disco que nunca saiu pra ele", async () => {
    expect(await servicoDoAmigo().marcar(amigo, [0], true, as(segunda), "kind-of-blue")).toBe(false);
    expect(db.tabelas.classicMarca ?? []).toEqual([]);
  });
  it("devolver marca a última vez que o disco saiu, sem mexer no placar, e dá pra desfazer", async () => {
    const servico = servicoDoAmigo(), domingo = () => db.tabelas.classicDay.find((row) => row.id === "domingo")!;
    expect(await servico.devolver(amigo, primeiroRock.key, true)).toBe(true);
    expect(domingo()).toMatchObject({ devolvido: true, result: metade });
    expect(await servico.devolver(amigo, primeiroRock.key, false)).toBe(true);
    expect(domingo().devolvido).toBe(false);
    expect(await servico.devolver(amigo, "kind-of-blue", true)).toBe(false);
  });
  it("o disco de hoje no Spotify é procurado com teto por convite, e o achado não é procurado de novo", async () => {
    vi.stubEnv("SPOTIFY_CLIENT_ID", "id"); vi.stubEnv("SPOTIFY_CLIENT_SECRET", "segredo");
    const procurar = vi.fn(async () => []);
    const porta = spotifyDoAmigo("convite", procurar);
    expect(await porta.conta(amigo)).toBeNull();
    for (let i = 0; i < 6; i++) await porta.procurar("Disco", "Artista");
    await expect(porta.procurar("Disco", "Artista")).rejects.toThrow();
    expect(procurar).toHaveBeenCalledTimes(6);
    await expect(spotifyDoAmigo("outro convite", procurar).procurar("Disco", "Artista")).resolves.toEqual([]);

    const achado = { id: "x", uri: "spotify:album:x", url: "https://open.spotify.com/album/x", name: outroRock.title, artists: [outroRock.artist], year: outroRock.year, totalTracks: outroRock.tracks, albumType: "album" };
    const busca = vi.fn(async () => [achado]);
    const servico = new ClassicsService(catalogo as never, { ...spotifyDoAmigo("terceiro", busca as never), catalogo: () => true }, false, true);
    expect((await servico.view(amigo, as(segunda))).today.spotify).toMatchObject({ url: achado.url, saved: null });
    await servico.view(amigo, as(segunda));
    expect(busca).toHaveBeenCalledTimes(1);
    vi.unstubAllEnvs();
  });
});

describe("a crítica e as revisitas", () => {
  const as = (dayKey: string) => new Date(`${dayKey}T15:00:00Z`);
  const saida = (dayKey: string, disco = primeiroRock) => ({ id: dayKey + disco.key, userId: amigo, dayKey, slot: 0, timezone: "UTC", albumKey: disco.key, genre: "rock", nextGenre: null, anunciado: null, pulado: null, devolvido: false, edition: edicao(disco), result: null, spotify: null, createdAt: agora, updatedAt: agora }) as unknown as Linha;
  const critica = () => db.tabelas.classicReview[0];
  beforeEach(() => {
    vi.useFakeTimers({ now: as(dia), toFake: ["Date"] });
    db.tabelas.classicDay = [saida(dia)];
    db.tabelas.classicReview = [{ id: "r1", userId: amigo, albumKey: primeiroRock.key, rating: 3, comment: "na primeira, estranhei", familiaridade: "primeira", contexto: "no ônibus", createdAt: as(dia), updatedAt: as(dia) }];
    db.tabelas.classicRevisita = [];
  });

  it("a crítica sem estrela aparece sem nota, no jornal e na estante", async () => {
    db.tabelas.classicReview = [];
    const servico = servicoDoAmigo();
    expect(await servico.review(amigo, primeiroRock.key, { comment: "ainda na terceira faixa" })).toBe(true);
    critica().createdAt = as(dia);
    const folha = await servico.view(amigo, as(dia));
    expect(folha.today.review).toEqual({ rating: null, comment: "ainda na terceira faixa", familiaridade: null, contexto: null, dia, revisavel: false, anteriores: [] });
    expect(folha.month.days.at(-1)?.rating).toBeNull();
    expect((await servico.estante(amigo, as(dia))).discos.find((d) => d.key === primeiroRock.key)).toMatchObject({ rating: null, comment: "ainda na terceira faixa" });
  });
  it("corrigir o texto não cria versão, nem noutro dia", async () => {
    const servico = servicoDoAmigo();
    await servico.review(amigo, primeiroRock.key, { rating: 4, comment: "corrigida" }, false, as("2026-12-20"));
    expect(critica()).toMatchObject({ rating: 4, comment: "corrigida", createdAt: as(dia) });
    expect(db.tabelas.classicRevisita).toEqual([]);
  });
  it("a crítica de uma volta guarda a de antes inteira, com o dia dela", async () => {
    const servico = servicoDoAmigo(), depois = "2026-12-20";
    vi.setSystemTime(as(depois));
    expect(await servico.review(amigo, primeiroRock.key, { rating: 5, comment: "agora entendi" }, true, as(depois))).toBe(true);
    expect(critica()).toMatchObject({ rating: 5, comment: "agora entendi", familiaridade: null, contexto: null });
    const [folhaDoDia] = await servico.day(amigo, dia, as(depois));
    expect(folhaDoDia.review).toMatchObject({ rating: 5, dia: depois, revisavel: false, anteriores: [{ rating: 3, comment: "na primeira, estranhei", familiaridade: "primeira", contexto: "no ônibus", dia }] });
    // no mesmo dia, mandar de novo é correção: não empilha
    await servico.review(amigo, primeiroRock.key, { rating: 5, comment: "agora entendi mesmo" }, true, as(depois));
    expect(db.tabelas.classicRevisita).toHaveLength(1);
    expect(critica().comment).toBe("agora entendi mesmo");
  });
  it("o placar que o dono vê do amigo segue sem texto, nota nem revisita", async () => {
    db.tabelas.visitorInvite = [{ id: "convite", userId: "dono", guestUserId: amigo, guest: { classicCadernos: ["rock"] } }];
    db.tabelas.classicRevisita = [{ id: "v1", userId: amigo, albumKey: primeiroRock.key, rating: 1, comment: "segredo", familiaridade: null, contexto: "em casa", escritaEm: as(dia) }];
    const { classicoDosAmigos } = await import("./amigos");
    const placar = await classicoDosAmigos("dono");
    expect(Object.keys(placar.convite).sort()).toEqual(["cadernos", "dias", "inteiros", "ultimo"]);
    expect(JSON.stringify(placar)).not.toMatch(/segredo|estranhei|ônibus|em casa|rating/);
  });
  it("o gancho só aparece depois que o outro disco saiu, e leva até a edição dele", async () => {
    const disco = (key: string) => CLASSICS.find((album) => album.key === key)!;
    db.tabelas.classicDay = [saida(dia, disco("ok-computer"))];
    const servico = servicoDoAmigo();
    expect((await servico.view(amigo, as(dia))).today.ganchos).toEqual([]);
    db.tabelas.classicDay = [saida("2026-12-01", disco("the-bends")), saida("2026-12-02", disco("kid-a")), saida(dia, disco("ok-computer"))];
    const { ganchos } = (await servico.view(amigo, as(dia))).today;
    expect(ganchos.flatMap((g) => g.discos)).toContainEqual({ title: "Kid A", dayKey: "2026-12-02", slot: 0 });
  });
});
