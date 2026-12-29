import { describe, expect, it } from "vitest";
import { artistMatches, dayProgress, trackIndex, type ClassicTrack, type Listen } from "./progress";
import { pastManchete, todayHeadline } from "./manchete";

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
  it("acento, & e Pt. são grafia, não outra faixa", () => {
    const disco = ["Você e Eu", "Another Brick in the Wall, Pt. 2", "Another Brick in the Wall, Pt. 1", "Rosemary & Thyme", "Pais e Filhos"].map((name) => ({ name, durationSec: 200 }));
    const qual = (track: string, artist = "Mutantes") => trackIndex(disco, ["Mutantes"], { artist, track });
    expect(qual("Voce & Eu")).toBe(0);
    expect(qual("Another Brick in the Wall (Part 2)")).toBe(1);
    expect(qual("Another Brick in the Wall Part 1")).toBe(2);
    expect(qual("Rosemary and Thyme")).toBe(3);
    expect(qual("Pais")).toBe(-1);
    expect(artistMatches(["Céu"], "Ceu")).toBe(true);
    expect(artistMatches(["Simon & Garfunkel"], "Simon and Garfunkel")).toBe(true);
  });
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
  it("pausa longa e voltar na seguinte é intervalo: a ordem segue, a tacada não", () => {
    const listens = [...emenda([0, 1]), ...emenda([2], t0 + 363 + 260 + 2 * 3600)];
    const p = dayProgress(tracks, artists, listens);
    expect(p).toMatchObject({ complete: true, tacada: false, inOrder: true, breaks: [], intervalos: [{ at: 2 }] });
  });
  it("virar o disco na troca de lado não é intervalo, e a tacada vale", () => {
    const seis: ClassicTrack[] = Array.from({ length: 6 }, (_, i) => ({ name: `F${i}`, durationSec: 300 }));
    let at = t0;
    // 20 minutos entre o fim do Lado A (faixa 3) e o começo do B
    const tudo = seis.map((t, i) => { const row = { artist: "X", track: t.name, at }; at += i === 2 ? 300 + 20 * 60 : 300; return row; });
    expect(dayProgress(seis, ["X"], tudo)).toMatchObject({ tacada: true, intervalos: [], breaks: [] });
    // a mesma pausa no meio do Lado A já é intervalo
    at = t0;
    const noMeio = seis.map((t, i) => { const row = { artist: "X", track: t.name, at }; at += i === 0 ? 300 + 20 * 60 : 300; return row; });
    expect(dayProgress(seis, ["X"], noMeio)).toMatchObject({ tacada: false, intervalos: [{ at: 1 }], breaks: [] });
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
  it("a mesma tocada vista duas vezes, uma na hora do começo e outra na do fim, não derruba a tacada", () => {
    // cada faixa chega de novo quando acaba: a cópia cai depois da faixa seguinte já ter começado
    const fim = emenda([0, 1, 2]).map((listen, i) => ({ ...listen, at: listen.at + tracks[i].durationSec + 5 }));
    const p = dayProgress(tracks, artists, [...emenda([0, 1, 2]), ...fim]);
    expect(p).toMatchObject({ heard: [0, 1, 2], complete: true, tacada: true, breaks: [], intervalos: [] });
  });
  it("voltar a uma faixa depois que ela acabou de vez ainda é voltar", () => {
    const volta = { artist: "Michael Jackson", track: tracks[0].name, at: t0 + 363 + 260 + 30 };
    const p = dayProgress(tracks, artists, [...emenda([0, 1]), volta, ...emenda([2], t0 + 363 + 260 + 30 + 363)]);
    expect(p.tacada).toBe(false);
  });
});

describe("manchete", () => {
  const base = { title: "Thriller", tracks };
  it("antes de ouvir, diz o tamanho do disco, sem cobrar que seja de uma vez", () => {
    expect(todayHeadline({ ...base, progress: dayProgress(tracks, artists, []), playing: -1 }).h).toBe("Thriller chega hoje: *14 minutos*");
  });
  it("tocando, ao vivo", () => {
    const m = todayHeadline({ ...base, progress: dayProgress(tracks, artists, emenda([0])), playing: 1 });
    expect(m).toMatchObject({ chapeu: "ao vivo", h: "Na ordem: *2 de 3*" });
  });
  it("inteiro e na ordem é edição extra, com ou sem intervalo; aos pedaços, não", () => {
    const como = (listens: ReturnType<typeof emenda>) => todayHeadline({ ...base, progress: dayProgress(tracks, artists, listens), playing: -1 });
    const direto = emenda([0, 1, 2]);
    expect(como(direto)).toMatchObject({ extra: true, chapeu: "edição extra", fina: "3 faixas, 14 minutos, de uma tacada." });
    // parou duas horas antes da última faixa e voltou de onde estava
    expect(como([...direto.slice(0, 2), { ...direto[2], at: direto[2].at + 7200 }])).toMatchObject({ extra: true, chapeu: "edição extra", fina: "3 faixas, 14 minutos, na ordem, em dois tempos." });
    expect(como(emenda([1, 0, 2])).extra).toBe(false);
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
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: dayProgress(sete, ["X"], []), playing: -1, segunda: "banca", proprias }).chapeu).toBe("segunda chance");
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: dayProgress(sete, ["X"], []), playing: -1, segunda: "pedido", proprias }).fina).toContain("Tu devolveu pra ouvir com calma.");
  });
});

describe("a 2ª edição e as edições que passaram", () => {
  const sete: ClassicTrack[] = Array.from({ length: 7 }, (_, i) => ({ name: `F${i}`, durationSec: 300 }));
  const proprias = { estreia: "Chuva, sino e as *três notas do diabo*", tacada: "O diabo *não quebrou*" };
  it("antes do play, o chapéu diz que é a 2ª edição; tocando, conta o andamento como sempre", () => {
    const vazio = dayProgress(sete, ["X"], []);
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: vazio, playing: -1, proprias, edicao2: true })).toMatchObject({ chapeu: "2ª edição", h: proprias.estreia });
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: vazio, playing: -1, edicao2: true }).chapeu).toBe("2ª edição");
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: vazio, playing: 0, edicao2: true }).chapeu).toBe("ao vivo");
  });
  it("a 2ª edição que veio da repescagem segue sendo a 2ª edição, e a manchete conta que voltou", () => {
    const m = todayHeadline({ title: "Black Sabbath", tracks: sete, progress: dayProgress(sete, ["X"], []), playing: -1, segunda: "banca", proprias, edicao2: true });
    expect(m.chapeu).toBe("2ª edição");
    expect(m.h).toContain("volta às bancas");
  });
  it("o progresso guarda a audição que fechou o disco, não a última", () => {
    let at = t0;
    const tudo = sete.map((t) => { const row = { artist: "X", track: t.name, at }; at += 300; return row; });
    const fechou = tudo[6].at;
    const p = dayProgress(sete, ["X"], [...tudo, { artist: "X", track: "F0", at: fechou + 900 }]);
    expect(p.completeAt).toBe(fechou);
    expect(p.lastAt).toBe(fechou + 900);
  });
  it("a edição que passou conta como o dia terminou, com o grifo e as manchetes do disco", () => {
    const fim = (over: Partial<{ heard: number; total: number; breaks: number; complete: boolean; tacada: boolean }>) => ({ heard: 7, total: 7, last: 6, breaks: 0, complete: true, tacada: false, ...over });
    expect(pastManchete("Black Sabbath", fim({ tacada: true }), proprias, sete)).toEqual({ chapeu: "edição extra", h: proprias.tacada, fina: "7 faixas, 35 minutos, de uma tacada.", extra: true });
    expect(pastManchete("Black Sabbath", fim({ tacada: true }), null).h).toBe("Inteiro, *na ordem*");
    // fechou aos pedaços: a manchete é a do disco, o chapéu e a linha fina contam o placar
    expect(pastManchete("Black Sabbath", fim({ breaks: 2 }), proprias)).toMatchObject({ chapeu: "fechou", h: proprias.estreia, fina: "7 de 7, com 2 quebras.", extra: false });
    expect(pastManchete("Black Sabbath", fim({ breaks: 1 }), null)).toMatchObject({ h: "Black Sabbath inteiro, *aos pedaços*", fina: "7 de 7, com 1 quebra." });
    expect(pastManchete("RAM", fim({ heard: 7, total: 12, complete: false, breaks: 1 }))).toMatchObject({ chapeu: "pela metade", h: "RAM para em *7 de 12*", fina: "7 faixas ouvidas de 12, com 1 quebra." });
    expect(pastManchete("Dirt", fim({ heard: 0, total: 13, complete: false }))).toMatchObject({ chapeu: "ficou na banca", h: "Dirt *ficou na banca*", fina: "Nenhuma das 13 faixas tocou nesse dia." });
    expect(pastManchete("Dirt", null)).toEqual({ chapeu: "na gráfica", h: "Dirt *ainda fechando* a conta", fina: "O placar desse dia ainda está sendo contado.", extra: false });
    // toda manchete de uma edição que passou tem exatamente um grifo
    for (const m of [pastManchete("A", null), pastManchete("A", fim({})), pastManchete("A", fim({ heard: 0 })), pastManchete("A", fim({ complete: false, heard: 3 }))]) expect(m.h.split("*")).toHaveLength(3);
  });
  it("o disco que fecha em tempos comemora como o de uma tacada; aos pedaços, só fecha", () => {
    let at = t0;
    const pausado = sete.map((t, i) => { const row = { artist: "X", track: t.name, at }; at += i === 1 ? 300 + 3600 : 300; return row; });
    const p = dayProgress(sete, ["X"], pausado);
    expect(p.complete && !p.tacada).toBe(true);
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: p, playing: -1, proprias })).toMatchObject({ chapeu: "edição extra", h: proprias.tacada, fina: "7 faixas, 35 minutos, na ordem, em dois tempos.", extra: true });
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: p, playing: -1 }).h).toBe("Inteiro, *na ordem*");
    at = t0;
    const fora = [0, 2, 1, 3, 4, 5, 6].map((i) => { const row = { artist: "X", track: sete[i].name, at }; at += 300; return row; });
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: dayProgress(sete, ["X"], fora), playing: -1 })).toMatchObject({ h: "Black Sabbath inteiro, *aos pedaços*", fina: "7 de 7, com 3 quebras na ordem." });
  });
  it("a pausa não é castigo: voltar é notícia, e o fim do Lado A pede pra virar o disco", () => {
    let at = t0;
    const ate = (n: number, pausaDepois = -1) => sete.slice(0, n).map((t, i) => { const row = { artist: "X", track: t.name, at }; at += i === pausaDepois ? 300 + 3600 : 300; return row; });
    const ladoA = dayProgress(sete, ["X"], ate(4));
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: ladoA, playing: -1 })).toMatchObject({ chapeu: "intervalo", h: "Hora de virar o disco: *Lado B*" });
    at = t0;
    const voltou = dayProgress(sete, ["X"], ate(3, 1));
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: voltou, playing: 2 })).toMatchObject({ chapeu: "ao vivo", h: "Voltou de onde parou: *faixa 3*" });
    expect(todayHeadline({ title: "Black Sabbath", tracks: sete, progress: voltou, playing: 3 }).h).toBe("Na ordem: *4 de 7*");
    // um resultado guardado antes do intervalo não ganha "na ordem" que ele não sabe
    const antigo = { heard: 7, total: 7, last: 6, breaks: 1, complete: true, tacada: false };
    expect(pastManchete("Black Sabbath", antigo).fina).toBe("7 de 7, com 1 quebra.");
    expect(pastManchete("Black Sabbath", { ...antigo, breaks: 0, intervalos: 2 }).fina).toBe("7 faixas, na ordem, em três tempos.");
  });
});
