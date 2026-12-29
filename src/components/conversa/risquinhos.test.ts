import { describe, expect, it } from "vitest";
import { contaDoDia, setaDaVolta } from "./risquinhos";

const lugar = { left: 100, top: 10, width: 90, height: 46 };
const largura = (riscos: Array<Array<{ x: number }>>) => Math.max(...riscos.flat().map((p) => p.x)) - lugar.left;

describe("os risquinhos da volta", () => {
  it("um risco por faixa, e o disco inteiro vira um visto só", () => {
    expect(contaDoDia(lugar, 7, false)).toHaveLength(7);
    expect(contaDoDia(lugar, 11, true)).toHaveLength(1);
  });
  it("dia cheio encolhe pra não invadir o vizinho", () => {
    expect(largura(contaDoDia(lugar, 16, false))).toBeLessThanOrEqual(lugar.width + 3);
  });
  it("a seta abre um vão pra medida e, sem espaço, vai inteira", () => {
    const saiu = { left: 0, top: 0, width: 200, height: 46 };
    expect(setaDaVolta(saiu, { ...saiu, left: 300 }, "7 dias").partida).not.toBeNull();
    expect(setaDaVolta(saiu, { ...saiu, left: 80 }, "7 dias").partida).toBeNull();
  });
});
