import { describe, expect, it } from "vitest";
import { CLASSICS, classicByKey, type AlbumGenre, type ClassicAlbum, type ClassicGenre } from "./catalog";
import { ORDEM_DO_GUIA } from "./guia";
import { temPonte } from "./pontes";
import { DESCANSO_DIAS, discoLongo, pickAlbum, proximoDisco, repescagens, RESPIRO_ARTISTA, shiftDay, sortear, type PickHistory } from "./selecao";

const inicio = "2026-01-01";
const dado = (seed: number) => () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };

/** A jornada inteira, um disco por dia, tudo ouvido. `pedido` diz o caderno de cada dia. */
function jornada({ cadernos = [], pedido = () => "mistura", quantos = CLASSICS.length }: { cadernos?: AlbumGenre[]; pedido?: (i: number) => ClassicGenre; quantos?: number } = {}): ClassicAlbum[] {
  const history: PickHistory[] = [], saiu: ClassicAlbum[] = [];
  for (let i = 0; i < quantos; i++) {
    const album = pickAlbum(pedido(i), history, saiu.at(-1)?.genre ?? null, shiftDay(inicio, i), cadernos);
    history.push({ albumKey: album.key, dayKey: shiftDay(inicio, i), heard: 5 });
    saiu.push(album);
  }
  return saiu;
}
function distancias(discos: ClassicAlbum[]): number[] {
  const ultimo = new Map<string, number>(), achadas: number[] = [];
  discos.forEach((album, i) => { const antes = ultimo.get(album.artist); if (antes !== undefined) achadas.push(i - antes); ultimo.set(album.artist, i); });
  return achadas;
}
const longosColados = (discos: ClassicAlbum[]) => discos.filter((album, i) => i > 0 && discoLongo(album) && discoLongo(discos[i - 1])).length;

describe("a fila proporcional", () => {
  const discos = jornada();
  const fim = (genre: AlbumGenre) => discos.findLastIndex((album) => album.genre === genre) + 1;

  it("passa pelo catálogo inteiro sem repetir disco", () => {
    expect(new Set(discos.map((album) => album.key)).size).toBe(CLASSICS.length);
  });
  it("a primeira volta segue a ordem do guia, cada caderno pelo primeiro da estante", () => {
    expect(discos.slice(0, 10).map((album) => album.genre)).toEqual([...ORDEM_DO_GUIA]);
    for (const album of discos.slice(0, 10)) expect(album.key).toBe(CLASSICS.find((outro) => outro.genre === album.genre)!.key);
  });
  it("todo caderno dura até a reta final, os pequenos também", () => {
    for (const genre of ORDEM_DO_GUIA) expect(fim(genre), genre).toBeGreaterThan(450);
    const reta = new Set(discos.slice(-150).map((album) => album.genre));
    expect(reta.size).toBe(10);
  });
  it("não gruda artista, caderno nem disco longo", () => {
    expect(Math.min(...distancias(discos))).toBeGreaterThanOrEqual(RESPIRO_ARTISTA);
    expect(discos.filter((album, i) => i > 0 && album.genre === discos[i - 1].genre)).toEqual([]);
    expect(longosColados(discos)).toBe(0);
  });
  it("aguenta o leitor pedindo caderno um dia em cada quatro", () => {
    for (const seed of [1, 2, 3, 4]) {
      const sorte = dado(seed), usados = new Map<string, number>();
      const total = (genre: AlbumGenre) => CLASSICS.filter((album) => album.genre === genre).length;
      const pedidos = Array.from({ length: 300 }, (): ClassicGenre => {
        const genre = ORDEM_DO_GUIA[Math.floor(sorte() * 10)];
        // caderno que já acabou não é pedido de novo: aí volta disco antigo, e é outra regra
        if (sorte() >= 0.25 || (usados.get(genre) ?? 0) >= total(genre) / 3) return "mistura";
        usados.set(genre, (usados.get(genre) ?? 0) + 1);
        return genre;
      });
      const discosPedidos = jornada({ pedido: (i) => pedidos[i], quantos: pedidos.length });
      expect(new Set(discosPedidos.map((album) => album.key)).size, `semente ${seed}`).toBe(pedidos.length);
      expect(Math.min(...distancias(discosPedidos)), `semente ${seed}`).toBeGreaterThanOrEqual(RESPIRO_ARTISTA);
      expect(longosColados(discosPedidos), `semente ${seed}`).toBe(0);
    }
  });
  it.each<[string, AlbumGenre[], number]>([
    ["pop, soul e rock", ["pop", "soul", "rock"], 90], ["só rap", ["rap"], 90], ["rock e metal", ["rock", "metal"], 90], ["jazz, mundo e folk", ["jazz", "mundo", "folk"], 54],
  ])("vale também pra quem escolheu poucos cadernos: %s", (_, cadernos, quantos) => {
    const dele = jornada({ cadernos, quantos });
    expect(dele.every((album) => cadernos.includes(album.genre))).toBe(true);
    expect(new Set(dele.map((album) => album.key)).size).toBe(quantos);
    expect(Math.min(...distancias(dele))).toBeGreaterThanOrEqual(RESPIRO_ARTISTA);
    expect(longosColados(dele)).toBe(0);
    // cada caderno abre com o primeiro da estante, mesmo com uma discografia grande com pressa de começar
    for (const genre of cadernos) expect(dele.find((album) => album.genre === genre)).toBe(CLASSICS.find((album) => album.genre === genre));
  });
  it("a mesma história dá sempre o mesmo disco", () => {
    const history = discos.slice(0, 40).map((album, i) => ({ albumKey: album.key, dayKey: shiftDay(inicio, i), heard: 5 }));
    const escolhe = () => proximoDisco(history, "mistura", discos[39].genre, shiftDay(inicio, 39)).key;
    expect(escolhe()).toBe(escolhe());
    expect(escolhe()).toBe(discos[40].key);
  });
});

describe("outro disco", () => {
  const rock = CLASSICS.filter((album) => album.genre === "rock"), hoje = "2026-12-10";
  const saiu = (discos: ClassicAlbum[]) => discos.map((album) => ({ albumKey: album.key, dayKey: "2026-11-01", heard: 5 }));

  it("sorteia um que ainda não saiu, no caderno do dia, nunca o próprio disco de hoje", () => {
    expect(sortear("rock", saiu(rock.slice(2)), { hoje: rock[1].key, todayKey: hoje, random: () => 0.99 })?.key).toBe(rock[0].key);
  });
  it("com tudo ouvido, não sorteia nada", () => {
    expect(sortear("mistura", saiu(CLASSICS), { todayKey: hoje })).toBeNull();
  });
  it("não pega o disco de amanhã nem bate com ele: outro caderno, outro artista, nunca dois longos colados", () => {
    const amanha = classicByKey("white-album") ?? CLASSICS.find((album) => album.genre === "rock" && discoLongo(album))!;
    const ontem = CLASSICS.find((album) => album.genre === "pop")!;
    for (let i = 0; i < 60; i++) {
      const album = sortear("mistura", saiu([ontem]), { hoje: "thriller", todayKey: hoje, amanha, random: () => i / 60 })!;
      expect(["rock", "pop"]).not.toContain(album.genre);
      expect(album.artist).not.toBe(amanha.artist);
      expect(discoLongo(album)).toBe(false);
    }
  });
  it("o trocado descansa um mês e depois volta pra fila", () => {
    const pulado = CLASSICS.find((album) => album.genre === "jazz")!;
    const history: PickHistory[] = [{ albumKey: "dark-side", dayKey: hoje, heard: 5, pulado: pulado.key }];
    expect(pickAlbum("jazz", history, "rock", shiftDay(hoje, DESCANSO_DIAS - 1)).key).not.toBe(pulado.key);
    expect(pickAlbum("jazz", history, "rock", shiftDay(hoje, DESCANSO_DIAS)).key).toBe(pulado.key);
  });
  it("se só sobrou o que descansa, ele sai antes de repetir disco ouvido", () => {
    const jazz = CLASSICS.filter((album) => album.genre === "jazz");
    const history: PickHistory[] = [...saiu(jazz.slice(1)), { albumKey: "dark-side", dayKey: hoje, heard: 5, pulado: jazz[0].key }];
    expect(pickAlbum("jazz", history, "rock", shiftDay(hoje, 1)).key).toBe(jazz[0].key);
  });
});

describe("o disco devolvido", () => {
  const saiu = (over: Partial<PickHistory> = {}): PickHistory => ({ albumKey: "thriller", dayKey: "2026-12-01", heard: 9, ...over });
  it("volta pela repescagem depois de uma semana, mesmo ouvido inteiro; sem devolver, não volta", () => {
    expect(repescagens([saiu({ devolvido: true })], "2026-12-08")).toEqual(["thriller"]);
    expect(repescagens([saiu({ devolvido: true })], "2026-12-07")).toEqual([]);
    expect(repescagens([saiu()], "2026-12-08")).toEqual([]);
  });
  it("vale a última vez que ele saiu: ouvido de novo sem devolver, fica na estante", () => {
    expect(repescagens([saiu({ devolvido: true }), saiu({ dayKey: "2026-12-09" })], "2026-12-20")).toEqual([]);
  });
});

describe("o empurrão das pontes", () => {
  it("aproxima discos que conversam, sem mexer na volta de abertura", () => {
    const fila = jornada();
    const ligados = fila.filter((album, i) => fila.slice(Math.max(0, i - 12), i).some((antes) => temPonte(antes.key, album.key)));
    // sem o empurrão são 9 na jornada inteira
    expect(ligados.length).toBeGreaterThanOrEqual(30);
    expect(fila.slice(0, 10).map((album) => album.key)).toEqual(ORDEM_DO_GUIA.map((caderno) => CLASSICS.find((album) => album.genre === caderno)!.key));
  });
});
