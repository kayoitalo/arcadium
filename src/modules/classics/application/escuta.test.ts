import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ dias: [] as any[], plays: [] as any[], reviews: [] as any[], favoritas: [] as any[] }));
vi.mock("@/lib/db/prisma", () => ({ prisma: {
  classicDay: { findMany: async () => db.dias },
  listeningEvent: { findMany: async ({ where }: any) => db.plays.filter((play) => play.playedAt >= where.playedAt.gte && play.playedAt <= where.playedAt.lte && !where.id?.notIn.includes(play.id)) },
  classicReview: { findMany: async ({ where }: any) => db.reviews.filter((row) => !where.rating || row.rating >= where.rating.gte), findUnique: async ({ where }: any) => db.reviews.find((row) => row.albumKey === where.userId_albumKey.albumKey) ?? null },
  classicFavorita: { findMany: async ({ where }: any) => db.favoritas.filter((row) => !where.albumKey || row.albumKey === where.albumKey) },
} }));
import { CLASSICS } from "../domain/catalog";
import { audicoesDoDia, discosDosArtistas, doDiaPorArtista, edicaoDe, faixasAmadas, semODia, voltaDaSemana } from "./escuta";
import { momentoDaVolta } from "@/modules/conversation/domain/volta";
import { momentsUntil } from "@/modules/conversation/domain/visitor-moments";

const [disco, outro] = CLASSICS;
const edicao = (album: typeof disco) => ({ collectionId: "1", albumName: album.title, artistName: album.artist, artworkUrl: "https://capa.invalid/a.jpg", sourceUrl: null,
  tracks: ["Alvorada", "Travessia", "Cais", "Varanda"].map((name) => ({ name, durationSec: 200 })) });
const dia = (dayKey: string, album = disco) => ({ dayKey, slot: 0, timezone: "UTC", albumKey: album.key, edition: edicao(album) });
let n = 0;
const toca = (at: string, track: string, artist = disco.artist) => ({ id: `p${n++}`, rawArtistName: artist, rawTrackName: track, playedAt: new Date(at), trackId: `t-${track}` });
const agora = new Date("2026-12-20T18:00:00Z");
beforeEach(() => { db.dias = []; db.plays = []; db.reviews = []; db.favoritas = []; });

describe("o nome das faixas", () => {
  const nomes = (...names: string[]) => edicaoDe({ tracks: names.map((name) => ({ name, durationSec: 1 })) })?.tracks.map((track) => track.name);
  it("sai sem o remaster da loja, mas não junta duas faixas nem mexe no que muda a música", () => {
    expect(nomes("Time (2011 Remaster)", "Money - 2005 Remaster", "Eclipse (Live)")).toEqual(["Time", "Money", "Eclipse (Live)"]);
    expect(nomes("Time", "Time (2011 Remaster)")).toEqual(["Time", "Time (2011 Remaster)"]);
  });
});

describe("a escuta em três", () => {
  it("só a faixa do disco, tocada no dia dele, é do dia; a volta e o resto são da pessoa", async () => {
    db.dias = [dia("2026-12-10")];
    const [doDia] = db.plays = [toca("2026-12-10T10:00:00Z", "Alvorada"), toca("2026-12-10T10:05:00Z", "Alvorada", "Alguém Totalmente Diferente"), toca("2026-12-10T10:10:00Z", "Outra dele"), toca("2026-12-14T10:00:00Z", "Alvorada")];
    const achadas = await audicoesDoDia("dono", undefined, agora);
    expect(achadas.map((play) => play.id)).toEqual([doDia.id]);
    expect(semODia(achadas)).toEqual({ id: { notIn: [doDia.id] } });
    expect([...doDiaPorArtista(achadas)]).toEqual([[disco.artist, 1]]);
    expect(doDiaPorArtista(achadas, new Date("2026-12-11T00:00:00Z")).size).toBe(0);
  });
  it("sem Clássico, não tira nada da conta", async () => {
    expect(semODia(await audicoesDoDia("dono"))).toEqual({});
  });
  it("na janela do dia que começa às 4 da manhã, a madrugada ainda é do dia", async () => {
    db.dias = [dia("2026-12-28")];
    db.plays = [toca("2026-12-28T03:00:00Z", "Cais"), toca("2026-12-29T03:00:00Z", "Cais"), toca("2026-12-29T05:00:00Z", "Cais")];
    expect((await audicoesDoDia("dono", undefined, new Date("2026-12-30T00:00:00Z"))).map((play) => play.id)).toEqual([db.plays[1].id]);
  });
});

describe("a volta que vira assunto", () => {
  it("uma faixa solta não basta", async () => {
    db.dias = [dia("2026-12-10")]; db.plays = [toca("2026-12-18T10:00:00Z", "Cais")];
    expect(await voltaDaSemana("dono", agora)).toBeNull();
  });
  it("o disco de hoje ainda não é volta", async () => {
    db.dias = [dia("2026-12-20")]; db.plays = ["Alvorada", "Travessia", "Cais"].map((track, i) => toca(`2026-12-20T10:0${i}:00Z`, track));
    expect(await voltaDaSemana("dono", agora)).toBeNull();
  });
  it("conta os dias, a favorita e a nota, só com o que está no histórico", async () => {
    db.dias = [dia("2026-12-10")]; db.reviews = [{ albumKey: disco.key, rating: 5 }]; db.favoritas = [{ albumKey: disco.key, nome: "Cais" }];
    db.plays = [toca("2026-12-10T10:00:00Z", "Cais"), toca("2026-12-17T10:00:00Z", "Cais"), toca("2026-12-18T10:00:00Z", "Cais"), toca("2026-12-18T10:04:00Z", "Alvorada")];
    const volta = (await voltaDaSemana("dono", agora))!;
    expect(volta).toMatchObject({ albumKey: disco.key, dias: 2, audicoes: 3, faixas: 2, total: 4, inteiro: false, nota: 5, trackId: "t-Cais" });
    const momento = momentoDaVolta(volta, "essa semana", null);
    expect(momento.headline).toBe(`Em 2 dias diferentes, você voltou pra ${disco.title}.`);
    expect(momento.narrative).toBe("No dia 10 dez quem escolheu foi o Clássico. Dessa vez foi você.");
    expect(momento.insight).toBe("Tua favorita, Cais, tocou 2 vezes.");
    // o desenho: a espera até a primeira volta, as faixas de cada dia e em quais dias cada uma tocou
    expect(momento.evidence).toMatchObject({ espera: 7, voltas: [{ dia: "17 dez", faixas: 1 }, { dia: "18 dez", faixas: 2 }],
      tracks: [{ track: "Alvorada", voltas: [1], favorita: false }, { track: "Cais", voltas: [0, 1], favorita: true }] });
    // a visita só vê depois das 12 horas
    expect(momentsUntil([momento], new Date("2026-12-18T10:00:00Z"))).toEqual([]);
    expect(momentsUntil([momento], new Date("2026-12-18T22:05:00Z"))).toHaveLength(1);
  });
  it("faixa de mesmo nome no disco do dia do mesmo artista não é volta ao outro", async () => {
    const [a, b] = CLASSICS.filter((album) => album.artist === "The Beatles");
    db.dias = [dia("2026-12-10", a), dia("2026-12-18", b)];
    db.plays = ["Alvorada", "Travessia", "Cais"].map((track, i) => toca(`2026-12-18T10:0${i}:00Z`, track, "The Beatles"));
    expect(await voltaDaSemana("dono", agora)).toBeNull();
  });
  it("o disco inteiro ganha das outras voltas", async () => {
    db.dias = [dia("2026-12-10"), dia("2026-12-11", outro)];
    db.plays = [toca("2026-12-16T10:00:00Z", "Cais"), toca("2026-12-17T10:00:00Z", "Cais"), ...["Alvorada", "Travessia", "Cais", "Varanda"].map((track, i) => toca(`2026-12-18T10:0${i}:00Z`, track, outro.artist))];
    const volta = (await voltaDaSemana("dono", agora))!;
    expect(volta).toMatchObject({ albumKey: outro.key, inteiro: true });
    expect(momentoDaVolta(volta, "", null).headline).toBe(`Você ouviu ${outro.title} inteiro de novo.`);
  });
});

describe("o que ficou do Clássico", () => {
  it("o Descobrir parte da favorita, ou de uma faixa do disco de 4 estrelas pra cima", async () => {
    db.dias = [dia("2026-12-10"), dia("2026-12-11", outro)];
    db.favoritas = [{ albumKey: disco.key, faixa: 2, nome: "Cais", createdAt: new Date("2026-12-11") }];
    db.reviews = [{ albumKey: disco.key, rating: 5, createdAt: new Date("2026-12-12") }, { albumKey: outro.key, rating: 4, createdAt: new Date("2026-12-12") }];
    const amadas = await faixasAmadas("dono", agora);
    expect(amadas.map((seed) => [seed.artistName, seed.region])).toEqual([[outro.artist, "classic_album"], [disco.artist, "classic_favorite"]]);
    expect(amadas[1].trackName).toBe("Cais");
    db.reviews = [{ albumKey: outro.key, rating: 2, createdAt: new Date("2026-12-12") }]; db.favoritas = [];
    expect(await faixasAmadas("dono", agora)).toEqual([]);
  });
  it("o retrato mostra só disco que já saiu, e o nome tem que ser o do artista", async () => {
    const queen = CLASSICS.find((album) => album.artist === "Queen")!;
    db.dias = [dia("2026-12-10", queen), dia("2026-12-25", disco)];
    db.reviews = [{ albumKey: queen.key, rating: 4 }];
    const achados = await discosDosArtistas("dono", ["Queen", "Queens of the Stone Age", disco.artist], agora);
    expect(achados.get("Queen")).toEqual([{ title: queen.title, saiuEm: "2026-12-10", nota: 4, favoritas: [] }]);
    expect([...achados.keys()]).toEqual(["Queen"]);
  });
});
