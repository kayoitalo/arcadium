import { describe, expect, it } from "vitest";
import { findCopies, type Play } from "./same-play";

const play = (at: number, track: string, artist = "Stevie Wonder", durationSec?: number): Play => ({ at, track, artist, durationSec });
/** Só os índices das cópias, em ordem. */
const copies = (plays: Play[]) => [...findCopies(plays).keys()].sort((x, y) => x - y);

describe("a mesma tocada vista duas vezes", () => {
  it("joins the start of a track with its end when the next one starts at the same second", () => {
    // o começo de um serviço e o fim do outro, como chegaram em 14/12/2026
    expect(copies([
      play(0, "Love's in Need of Love Today"),
      play(427, "Have a Talk with God"), play(427, "Love's In Need Of Love Today"),
      play(590, "Have A Talk With God"), play(590, "Village Ghetto Land"),
      play(795, "Village Ghetto Land"), play(796, "Contusion"),
    ])).toEqual([2, 3, 5]);
  });

  it("keeps a real repeat when only one service sends the plays", () => {
    expect(copies([play(0, "Crazy", "Aerosmith", 317), play(317, "Crazy", "Aerosmith", 317), play(634, "Dream On", "Aerosmith", 260)])).toEqual([]);
  });

  it("counts a track played twice in a row as two, even with both services sending", () => {
    const rows = [
      play(0, "Sir Duke"), play(234, "I Wish"), play(234, "Sir Duke"),
      play(487, "I Wish"), play(488, "I Wish"), play(741, "I Wish"), play(741, "As"),
    ];
    // Sir Duke uma vez, I Wish duas, As uma
    expect(rows.length - copies(rows).length).toBe(4);
  });

  it("joins a lone track only near a proven pair, and only within its length", () => {
    const pair = [play(0, "Time", "Pink Floyd"), play(420, "Money", "Pink Floyd"), play(420, "Time", "Pink Floyd"), play(800, "Money", "Pink Floyd")];
    expect(copies([...pair, play(9000, "Teardrop", "Massive Attack", 330), play(9331, "Teardrop", "Massive Attack", 330)])).toEqual([2, 3, 5]);
    expect(copies([...pair, play(9000, "Teardrop", "Massive Attack", 330), play(9800, "Teardrop", "Massive Attack", 330)])).toEqual([2, 3]);
    expect(copies([play(9000, "Teardrop", "Massive Attack", 330), play(9331, "Teardrop", "Massive Attack", 330)])).toEqual([]);
  });

  it("knows the same name written two ways, but not two different songs or artists", () => {
    expect(copies([play(0, "Doo Wop (That Thing)", "Ms. Lauryn Hill"), play(3, "Doo Wop (That Thing)", "Lauryn Hill")])).toEqual([1]);
    expect(copies([play(0, "The Kill", "30 Seconds to Mars"), play(232, "The Kill", "Thirty Seconds To Mars"), play(232, "Closer", "Nine Inch Nails")])).toEqual([1]);
    expect(copies([play(0, "Construção", "Chico Buarque"), play(2, "Construcao", "Chico Buarque")])).toEqual([1]);
    expect(copies([play(0, "Hurt", "Nine Inch Nails"), play(200, "Hurt", "Johnny Cash"), play(200, "Closer", "Nine Inch Nails")])).toEqual([]);
  });

  it("does not depend on the order the plays arrive in", () => {
    expect([...findCopies([play(420, "Time"), play(420, "Money"), play(0, "Time")])]).toEqual([[0, 2]]);
  });
});
