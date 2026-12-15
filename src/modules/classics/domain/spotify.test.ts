import { describe, expect, it } from "vitest";
import { dayProgress } from "./progress";
import { comSpotify, juntarOuvidas, pickSpotifyAlbum, readDaySpotify, spotifyOuvidas, type SpotifyAlbumCandidate, type SpotifyPlay } from "./spotify";

const tracks = [{ name: "Speak to Me", durationSec: 90 }, { name: "Breathe (In the Air)", durationSec: 163 }, { name: "On the Run", durationSec: 216 }];
const artists = ["Pink Floyd"];
const hit = (over: Partial<SpotifyAlbumCandidate>): SpotifyAlbumCandidate => ({ id: "x", uri: "spotify:album:x", url: "https://open.spotify.com/album/x", name: "The Dark Side of the Moon", artists: ["Pink Floyd"], year: 1973, totalTracks: 10, albumType: "album", ...over });
const play = (over: Partial<SpotifyPlay>): SpotifyPlay => ({ artist: "Pink Floyd", artists: ["Pink Floyd"], track: "Speak to Me", at: 1_000, albumId: "dsotm", trackNumber: 1, discNumber: 1, ...over });
const album = { title: "The Dark Side of the Moon", artist: "Pink Floyd", year: 1973, tracks: 10 };

describe("o disco no Spotify", () => {
  it("fica com o do artista e do título, e não com o ao vivo nem o de outro artista", () => {
    const certo = hit({ id: "certo", name: "The Dark Side of the Moon (2011 Remastered Version)" });
    const escolhido = pickSpotifyAlbum([hit({ id: "vivo", name: "The Dark Side of the Moon (Live at Wembley 1974)" }), hit({ id: "tributo", artists: ["The Flaming Lips"] }), certo], album);
    expect(escolhido?.id).toBe("certo");
  });
  it("prefere o do ano e do tamanho original a uma reedição", () => {
    const escolhido = pickSpotifyAlbum([hit({ id: "50", year: 2023, totalTracks: 10 }), hit({ id: "73", year: 1973, totalTracks: 10 })], album);
    expect(escolhido?.id).toBe("73");
  });
  it("não acha nada quando o Spotify não tem o disco", () => {
    expect(pickSpotifyAlbum([hit({ name: "Wish You Were Here" })], album)).toBeNull();
  });
  it("num disco ao vivo, o remix do ao vivo continua de fora", () => {
    expect(pickSpotifyAlbum([hit({ id: "remix", name: "Alive 2007 (Remixes)", artists: ["Daft Punk"], year: 2007, totalTracks: 12 })], { title: "Alive 2007", artist: "Daft Punk", year: 2007, tracks: 12, live: true })).toBeNull();
  });
  it("num disco ao vivo, o ao vivo é o próprio disco", () => {
    expect(pickSpotifyAlbum([hit({ id: "vivo", name: "Alive 2007", artists: ["Daft Punk"], year: 2007, totalTracks: 12 })], { title: "Alive 2007", artist: "Daft Punk", year: 2007, tracks: 12, live: true })?.id).toBe("vivo");
  });
});

describe("as tocadas do Spotify no dia", () => {
  it("casam pelo nome, e pelo número da faixa quando o nome não bate mas o disco é o mesmo", () => {
    const ouvidas = spotifyOuvidas([play({ track: "Speak To Me - 2023 Remaster", at: 10 }), play({ track: "Breathe", trackNumber: 2, at: 100 }), play({ track: "Faixa de outro disco", albumId: "outro", trackNumber: 3, at: 400 })], tracks, artists, "dsotm");
    expect(ouvidas).toEqual([{ i: 0, at: 10 }, { i: 1, at: 100 }]);
  });
  it("pelo nome vale mesmo fora do disco achado, como no histórico, e o número da faixa não interfere", () => {
    expect(spotifyOuvidas([play({ track: "Breathe", albumId: "coletanea", trackNumber: 7, at: 50 }), play({ track: "Speak To Me", albumId: null, trackNumber: 9, at: 60 })], tracks, artists, "dsotm"))
      .toEqual([{ i: 1, at: 50 }, { i: 0, at: 60 }]);
  });
  it("o número da faixa só vale no disco 1 e dentro da edição", () => {
    expect(spotifyOuvidas([play({ track: "?", trackNumber: 2, discNumber: 2 }), play({ track: "?", trackNumber: 9 })], tracks, artists, "dsotm")).toEqual([]);
  });
  it("guardar de novo a mesma tocada não repete", () => {
    expect(juntarOuvidas([{ i: 0, at: 10 }], [{ i: 0, at: 40 }, { i: 1, at: 100 }])).toEqual([{ i: 0, at: 10 }, { i: 1, at: 100 }]);
  });
  it("a tocada que o histórico já tem (o ListenBrainz alimentado pelo Spotify) não entra duas vezes nem quebra a tacada", () => {
    const historico = [{ artist: "Pink Floyd", track: "Speak to Me", at: 1_000 }, { artist: "Pink Floyd", track: "Breathe (In the Air)", at: 1_090 }];
    // a mesma audição vista pelo Spotify com a hora deslocada, mais a faixa 3 que o histórico ainda não tem
    const juntas = comSpotify(historico, [{ i: 0, at: 1_030 }, { i: 1, at: 1_150 }, { i: 2, at: 1_253 }], tracks, artists);
    expect(juntas).toHaveLength(3);
    const progresso = dayProgress(tracks, artists, juntas);
    expect(progresso.complete).toBe(true);
    expect(progresso.tacada).toBe(true);
  });
  it("só com o Spotify, o disco é contado igual", () => {
    const progresso = dayProgress(tracks, artists, comSpotify([], [{ i: 0, at: 0 }, { i: 1, at: 90 }, { i: 2, at: 253 }], tracks, artists));
    expect(progresso.heard).toEqual([0, 1, 2]);
    expect(progresso.tacada).toBe(true);
  });
  it("lê o que ficou guardado no dia e ignora o que não é ouvida", () => {
    expect(readDaySpotify({ albumId: "a", uri: "spotify:album:a", url: "u", ouvidas: [{ i: 1, at: 5 }, { i: "x" }] })?.ouvidas).toEqual([{ i: 1, at: 5 }]);
    expect(readDaySpotify(null)).toBeNull();
    // o que ficou de antes do marcador já tinha procurado o disco; ouvidas guardadas antes de achar o disco, não
    expect(readDaySpotify({ albumId: null, uri: null, url: null, ouvidas: [] })?.procurado).toBe(true);
    expect(readDaySpotify({ albumId: null, uri: null, url: null, ouvidas: [], procurado: false })?.procurado).toBe(false);
  });
});
