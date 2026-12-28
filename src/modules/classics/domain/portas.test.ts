import { describe, expect, it } from "vitest";
import { CLASSICS } from "./catalog";
import { capaDaPorta, classicoDaPorta, fichaDe, portasAbertas } from "./portas";
import { FICHAS_DA_BUSCA, PORTAS_DA_BUSCA } from "./portas.busca";

const chaves = new Set(CLASSICS.map((album) => album.key));

describe("as portas de cada disco", () => {
  it("a coleta só fala de disco do catálogo, sem porta repetida e com capa no lugar certo", () => {
    for (const [key, portas] of Object.entries(PORTAS_DA_BUSCA)) {
      expect(chaves.has(key), key).toBe(true);
      expect(new Set(portas.map(([id]) => id)).size, key).toBe(portas.length);
      for (const [, , faixa, titulo, artista, , , capa] of portas) {
        expect(faixa && titulo && artista, key).toBeTruthy();
        if (capa) expect(capa, key).toMatch(/^[0-9a-f-]{36}\/\d+$/);
      }
    }
    for (const key of Object.keys(FICHAS_DA_BUSCA)) expect(chaves.has(key), key).toBe(true);
  });

  it("um pedaço veio de antes do disco, e quem usou veio depois", () => {
    const trocadas = CLASSICS.flatMap((album) => portasAbertas(album.key, chaves).filter((porta) => porta.ano && (
      porta.tipo === "trecho" || porta.tipo === "antes" ? porta.ano > album.year : (porta.tipo === "usou" || porta.tipo === "regravou") && porta.ano < album.year
    )).map((porta) => `${album.key}: ${porta.titulo}`));
    expect(trocadas).toEqual([]);
  });

  it("nenhum disco mostra porta pra um da fila que ainda não saiu", () => {
    for (const key of chaves) for (const porta of portasAbertas(key, new Set([key]))) expect(classicoDaPorta(porta), `${key} ${porta.titulo}`).toBeNull();
  });

  it("a porta que daria num disco da fila aparece quando ele sai, marcada como da estante", () => {
    const depois = portasAbertas("africa-brasil", chaves).filter((porta) => porta.naEstante);
    expect(depois.length).toBeGreaterThan(0);
    expect(portasAbertas("africa-brasil", new Set(["africa-brasil"])).some((porta) => porta.naEstante)).toBe(false);
  });

  it("no máximo sete portas, e só duas saindo da mesma faixa", () => {
    for (const key of chaves) {
      const portas = portasAbertas(key, chaves), porFaixa = new Map<string, number>();
      expect(portas.length, key).toBeLessThanOrEqual(7);
      for (const { faixa } of portas) if (faixa) porFaixa.set(faixa, (porFaixa.get(faixa) ?? 0) + 1);
      for (const [faixa, quantas] of porFaixa) expect(quantas, `${key} ${faixa}`).toBeLessThanOrEqual(2);
    }
  });

  it("acha a capa pelo id guardado na coleção, e nada pra um id que não é de porta", () => {
    expect(capaDaPorta("dummy:ikes-rap-ii")).toContain("coverartarchive.org");
    expect(capaDaPorta("dummy:nao-existe")).toBeNull();
    expect(capaDaPorta("cmabc123")).toBeNull();
  });

  it("o que foi conferido à mão passa por cima da coleta", () => {
    expect(fichaDe("dummy")?.estudios).toEqual(["State of Art", "Coach House"]);
    expect(portasAbertas("dummy", new Set(["dummy"])).map((porta) => porta.id)).toContain("danube-incident");
  });
});
