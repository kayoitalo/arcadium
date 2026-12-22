import { describe, expect, it } from "vitest";
import { chaveDoDia, CORTE_DA_VIRADA, dayWindow, windowOf } from "./calendar";

const SP = "America/Sao_Paulo";
const dia = (iso: string, fuso = SP) => dayWindow(new Date(iso), fuso);

describe("a virada do dia às 4 da manhã", () => {
  it("o disco das 23h30 e o da 0h20 são do mesmo dia, e às 4h vira", () => {
    expect(dia("2026-12-29T23:30:00-03:00").dayKey).toBe("2026-12-29");
    expect(dia("2026-12-30T00:20:00-03:00").dayKey).toBe("2026-12-29");
    expect(dia("2026-12-30T03:59:59-03:00").dayKey).toBe("2026-12-29");
    expect(dia("2026-12-30T04:00:00-03:00").dayKey).toBe("2026-12-30");
  });
  it("antes do corte o dia continua virando à meia-noite, com o mesmo intervalo de sempre", () => {
    expect(dia("2026-12-21T00:20:00-03:00").dayKey).toBe("2026-12-21");
    expect(windowOf("2026-12-20", SP)).toEqual({ start: new Date("2026-12-20T03:00:00Z"), end: new Date("2026-12-21T03:00:00Z") });
  });
  it("a véspera do corte emenda as duas regras: nenhuma hora fica sem dia nem com dois", () => {
    expect(CORTE_DA_VIRADA).toBe("2026-12-28");
    const vespera = windowOf("2026-12-27", SP), corte = windowOf("2026-12-28", SP);
    expect(vespera).toEqual({ start: new Date("2026-12-27T03:00:00Z"), end: new Date("2026-12-28T07:00:00Z") });
    expect(corte.start).toEqual(vespera.end);
    expect(dia("2026-12-28T02:00:00-03:00").dayKey).toBe("2026-12-27");
    expect(dia("2026-12-28T04:00:00-03:00").dayKey).toBe("2026-12-28");
  });
  it("a chave, o dia de agora e o intervalo dizem a mesma coisa em qualquer fuso", () => {
    for (const fuso of [SP, "UTC", "Pacific/Honolulu", "Asia/Tokyo", "Pacific/Auckland", "Europe/Lisbon"]) {
      for (let h = 0; h < 24 * 5; h += 3) {
        const agora = new Date(Date.parse("2026-12-26T01:10:00Z") + h * 3_600_000), janela = dayWindow(agora, fuso);
        expect(chaveDoDia(fuso)(agora.getTime() / 1000)).toBe(janela.dayKey);
        expect(windowOf(janela.dayKey, fuso)).toEqual({ start: janela.start, end: janela.end });
        expect(agora >= janela.start && agora < janela.end).toBe(true);
      }
    }
  });
});
