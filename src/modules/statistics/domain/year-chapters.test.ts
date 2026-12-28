import { describe, expect, it } from "vitest";
import { doorWords, yearChapters, type YearDoor, type YearFacts } from "./year-chapters";

const facts: YearFacts = {
  year: 2026, ongoing: false, throughMonth: 12, plays: 18432, artists: 640,
  topArtist: { name: "Milton Nascimento", plays: 412 },
  newcomer: { name: "Chico Science & Nação Zumbi", plays: 188, firstMonth: 10 },
  topAlbum: { name: "Clube da Esquina", artist: "Milton Nascimento & Lô Borges", plays: 212, months: 12, coverUrl: null },
  peakHour: { hour: 21, plays: 2100 },
  fullestMonth: { month: 3, plays: 2400 },
};

describe("teu ano, em capítulos", () => {
  it("tells nothing about a year without plays", () => {
    expect(yearChapters({ ...facts, plays: 0 })).toEqual([]);
  });

  it("tells each chapter with the number that backs it, and marks a piece the sentence really contains", () => {
    const chapters = yearChapters(facts);
    expect(chapters.map((chapter) => chapter.id)).toEqual(["frase", "chegou", "hora", "mes", "disco"]);
    for (const chapter of chapters) expect(chapter.headline.toLowerCase()).toContain(chapter.mark.toLowerCase());
    expect(chapters[0].headline).toContain("18.432");
    expect(chapters[1].headline).toContain("outubro");
    expect(chapters[2].headline).toContain("às 21h");
    expect(yearChapters({ ...facts, peakHour: { hour: 12, plays: 463 } })[2].headline).toBe("O teu ano tocou mais ao meio-dia.");
    expect(yearChapters({ ...facts, peakHour: { hour: 0, plays: 9 } })[2].headline).toContain("à meia-noite");
    expect(yearChapters({ ...facts, peakHour: { hour: 1, plays: 9 } })[2].headline).toContain("à 1h");
    expect(chapters[3].headline).toMatch(/^Março/);
    expect(chapters[4].narrative).toContain("todos os meses");
    expect(chapters[4].proof).toMatchObject({ kind: "cover", tally: 12 });
  });

  it("says 'até aqui' while the year is still running and skips what has no proof", () => {
    const chapters = yearChapters({ ...facts, ongoing: true, throughMonth: 11, newcomer: null, topAlbum: null, fullestMonth: null });
    expect(yearChapters({ ...facts, ongoing: true, throughMonth: 11, topAlbum: { ...facts.topAlbum!, months: 11 } }).at(-1)!.narrative).toContain("todos os meses");
    expect(chapters[0].headline).toMatch(/^2026, até aqui/);
    expect(chapters.map((chapter) => chapter.id)).toEqual(["frase", "hora"]);
  });

  it("does not present the year's top artist as a newcomer twice", () => {
    expect(yearChapters({ ...facts, newcomer: { name: "Milton Nascimento", plays: 412, firstMonth: 1 } }).some((chapter) => chapter.id === "chegou")).toBe(false);
  });

  it("counts months for an album that did not appear all year", () => {
    const disco = yearChapters({ ...facts, topAlbum: { ...facts.topAlbum!, months: 1 } }).find((chapter) => chapter.id === "disco")!;
    expect(disco.narrative).toContain("1 mês");
  });

  const porta = (month: number, classics: YearDoor["classics"] = null): YearDoor => ({ month, plays: 1200, title: "Clube da Esquina (Remastered)", artist: "Milton Nascimento", coverUrl: null, classics });

  it("abre no corredor quando há pelo menos dois meses pra andar", () => {
    expect(yearChapters({ ...facts, doors: [porta(3)] })[0].id).toBe("frase");
    const [corredor] = yearChapters({ ...facts, doors: [porta(3), porta(4)] });
    expect(corredor.proof).toMatchObject({ kind: "corridor", doors: [{ month: 3 }, { month: 4 }] });
    expect(corredor.headline).toContain(corredor.mark);
  });

  it("a porta conta os discos inteiros do mês ou, sem clássico, quanto tocou", () => {
    expect(doorWords(porta(3))).toEqual({ month: "março", headline: "1.200 audições", narrative: "O disco foi Clube da Esquina, de Milton Nascimento." });
    expect(doorWords(porta(12, { inteiros: 1, sairam: 4, cinco: 0 }))).toEqual({ month: "dezembro", headline: "1 disco inteiro", narrative: "O que ficou foi Clube da Esquina." });
    expect(doorWords(porta(12, { inteiros: 9, sairam: 12, cinco: 2 })).narrative).toBe("2 com cinco estrelas. O que ficou foi Clube da Esquina.");
    expect(doorWords(porta(12, { inteiros: 0, sairam: 2, cinco: 0 })).headline).toBe("1.200 audições");
  });

  it("conta os clássicos e a volta improvável, e cala quando não há", () => {
    const disco = { title: "Dummy", artist: "Portishead", coverUrl: null };
    const classics = { sairam: 28, inteiros: 21, favoritas: 1, cinco: [disco], meses: [], volta: { ...disco, dias: 4, antes: 0 } };
    const [classicos, volta] = yearChapters({ ...facts, classics }).slice(-2);
    expect(classicos).toMatchObject({ id: "classicos", headline: "21 clássicos foram até o fim.", narrative: "Saíram 28. 1 levou cinco estrelas. 1 faixa virou favorita." });
    expect(volta).toMatchObject({ id: "volta", headline: "Ninguém esperava Dummy.", proof: { tally: 4 } });
    expect(volta.narrative).toContain("nunca tinha tocado aqui");
    for (const chapter of [classicos, volta]) expect(chapter.headline).toContain(chapter.mark);
    expect(yearChapters({ ...facts, classics: { ...classics, inteiros: 0, volta: null } }).some((chapter) => ["classicos", "volta"].includes(chapter.id))).toBe(false);
  });
});
