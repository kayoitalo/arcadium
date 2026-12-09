import { describe, expect, it } from "vitest";
import { artistMatches, dayProgress, trackIndex, type ClassicTrack, type Listen } from "./progress";
import { pastHeadline, todayHeadline } from "./manchete";

const tracks: ClassicTrack[] = [
  { name: "Wanna Be Startin' Somethin'", durationSec: 363 },
  { name: "Baby Be Mine", durationSec: 260 },
  { name: "The Girl Is Mine", durationSec: 222 },
];
const artists = ["Michael Jackson"];
const t0 = 1_800_000_000;
/** Toca as faixas pedidas em sequência, cada uma emendada na anterior. */
function emenda(indices: number[], start = t0, artist = "Michael Jackson"): Listen[] {
  let at = start;
  return indices.map((index) => { const row = { artist, track: tracks[index].name, at }; at += tracks[index].durationSec; return row; });
}

describe("casamento de faixa", () => {
  it("aceita remaster e convidado, recusa outro artista", () => {
    expect(trackIndex(tracks, artists, { artist: "Michael Jackson", track: "Baby Be Mine - 2008 Remaster" })).toBe(1);
    expect(trackIndex(tracks, artists, { artist: "Michael Jackson", track: "The Girl Is Mine (feat. Paul McCartney)" })).toBe(2);
    expect(trackIndex(tracks, artists, { artist: "Cover Band", track: "Baby Be Mine" })).toBe(-1);
  });
  it("o subtítulo que só renomeia a faixa não impede o casamento, nos dois sentidos", () => {
    const sabbath: ClassicTrack[] = [
      { name: "N.I.B.", durationSec: 364 },
      { name: "Evil Woman (Don't Play Your Games with Me)", durationSec: 202 },
      { name: "Sleeping Village", durationSec: 226 },
    ];
    expect(trackIndex(sabbath, ["Black Sabbath"], { artist: "Black Sabbath", track: "Evil Woman - 2009 Remaster" })).toBe(1);
    expect(trackIndex(sabbath, ["Black Sabbath"], { artist: "Black Sabbath", track: "N.I.B. - 2009 Remaster" })).toBe(0);
    expect(trackIndex([{ name: "Evil Woman", durationSec: 202 }], ["Black Sabbath"], { artist: "Black Sabbath", track: "Evil Woman (Don't Play Your Games with Me)" })).toBe(0);
  });
  it("ao vivo, remix e reprise continuam sendo outra faixa; nome curto ambíguo não casa", () => {
    const floyd: ClassicTrack[] = [{ name: "Breathe", durationSec: 163 }, { name: "Breathe (Reprise)", durationSec: 120 }, { name: "Time", durationSec: 413 }];
    expect(trackIndex(floyd, ["Pink Floyd"], { artist: "Pink Floyd", track: "Breathe (In the Air)" })).toBe(0);
    expect(trackIndex(floyd, ["Pink Floyd"], { artist: "Pink Floyd", track: "Breathe (Reprise)" })).toBe(1);
    expect(trackIndex(floyd, ["Pink Floyd"], { artist: "Pink Floyd", track: "Time (Live)" })).toBe(-1);
    const dupla: ClassicTrack[] = [{ name: "Song (Part 1)", durationSec: 100 }, { name: "Song (Part 2)", durationSec: 100 }];
    expect(trackIndex(dupla, ["X"], { artist: "X", track: "Song" })).toBe(-1);
    expect(trackIndex([{ name: "Song", durationSec: 100 }], ["X"], { artist: "X", track: "Song (Part 2)" })).toBe(-1);
    expect(trackIndex([{ name: "Canção", durationSec: 100 }], ["X"], { artist: "X", track: "Canção (Versão)" })).toBe(-1);
  });
  it("artista em dupla casa com cada um", () => {
    expect(artistMatches(["Paul & Linda McCartney"], "Paul McCartney")).toBe(true);
    expect(artistMatches(["Milton Nascimento & Lô Borges"], "Lô Borges")).toBe(true);
    expect(artistMatches(["Paul & Linda McCartney"], "Linkin Park")).toBe(false);
  });
});

describe("progresso do dia", () => {
  it("sem audição, nada", () => {
    const p = dayProgress(tracks, artists, []);
    expect(p).toMatchObject({ heard: [], inOrder: true, complete: false, tacada: false });
  });
  it("do começo ao fim, emendado, é tacada", () => {
    const p = dayProgress(tracks, artists, emenda([0, 1, 2]));
    expect(p).toMatchObject({ heard: [0, 1, 2], complete: true, tacada: true, inOrder: true, breaks: [] });
    expect(p.heardSec).toBe(845);
  });
  it("pausa longa vira quebra e tira a tacada", () => {
    const listens = [...emenda([0, 1]), ...emenda([2], t0 + 363 + 260 + 2 * 3600)];
    const p = dayProgress(tracks, artists, listens);
    expect(p).toMatchObject({ complete: true, tacada: false, inOrder: false, breaks: [{ at: 2, kind: "pausa" }] });
  });
  it("faixa fora da vez fura a fila", () => {
    const p = dayProgress(tracks, artists, emenda([0, 2, 1]));
    expect(p.breaks[0]).toEqual({ at: 2, kind: "ordem" });
    expect(p.tacada).toBe(false);
    expect(p.complete).toBe(true);
  });
  it("repetir a mesma faixa não conta duas vezes", () => {
    const p = dayProgress(tracks, artists, [...emenda([0]), { artist: "Michael Jackson", track: tracks[0].name, at: t0 + 10 }]);
    expect(p.heard).toEqual([0]);
    expect(p.breaks).toEqual([]);
  });
});

describe("manchete", () => {
  const base = { title: "Thriller", tracks };
  it("antes de ouvir, desafia", () => {
    expect(todayHeadline({ ...base, progress: dayProgress(tracks, artists, []), playing: -1 }).h).toBe("Thriller chega hoje e desafia: *14 minutos* sem parar");
  });
  it("tocando, ao vivo", () => {
    const m = todayHeadline({ ...base, progress: dayProgress(tracks, artists, emenda([0])), playing: 1 });
    expect(m).toMatchObject({ chapeu: "ao vivo", h: "Na ordem e sem parar: *2 de 3*" });
  });
  it("tacada é edição extra", () => {
    expect(todayHeadline({ ...base, progress: dayProgress(tracks, artists, emenda([0, 1, 2])), playing: -1 }).extra).toBe(true);
  });
  it("edições anteriores", () => {
    expect(pastHeadline("RAM", { heard: 7, total: 12, last: 6, breaks: 0, complete: false, tacada: false })).toBe("RAM para em 7 de 12");
    expect(pastHeadline("Dirt", null)).toBe("Dirt ficou na banca");
  });
});

describe("as manchetes próprias do disco", () => {
  const sete: ClassicTrack[] = Array.from({ length: 7 }, (_, i) => ({ name: `F${i}`, durationSec: 300 }));
  const proprias = { estreia: "Chuva, sino e as *três notas do diabo*", tacada: "O diabo *não quebrou*" };
  it("trocam a estreia e a tacada; o meio segue contando o andamento", () => {
    const vazio = dayProgress(sete, ["X"], []);
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: vazio, playing: -1, proprias }).h).toBe(proprias.estreia);
    let at = t0;
    const tudo = sete.map((t) => { const row = { artist: "X", track: t.name, at }; at += 300; return row; });
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: dayProgress(sete, ["X"], tudo), playing: -1, proprias }).h).toBe(proprias.tacada);
    const tres = dayProgress(sete, ["X"], tudo.slice(0, 3));
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: tres, playing: -1, proprias }).h).toContain("faixa 3");
  });
  it("a repescagem vale mais que a estreia própria", () => {
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: dayProgress(sete, ["X"], []), playing: -1, segunda: true, proprias }).chapeu).toBe("segunda chance");
  });
});
