import { describe, expect, it } from "vitest";
import type { ConversationMoment } from "./conversation.types";
import { momentsUntil } from "./visitor-moments";

const until = new Date("2026-12-27T08:00:00Z");
const moment = (kind: string, lastAt?: string, period = "7d") => ({ key: `${kind}:${period}`, period, evidence: { kind, ...(lastAt ? { lastAt } : {}) } }) as unknown as ConversationMoment;

describe("os assuntos da visita", () => {
  it.each(["transition", "loop", "comeback", "debut", "night", "binge"])("%s só aparece depois das horas de espera", (kind) => {
    expect(momentsUntil([moment(kind, "2026-12-27T08:00:00.000Z")], until)).toEqual([]);
    expect(momentsUntil([moment(kind, "2026-12-27T07:59:59.000Z")], until)).toHaveLength(1);
  });
  it("a prova sem hora fica; o último dia nunca entra", () => {
    const moments = [moment("ranking"), moment("decades", undefined, "30d"), moment("outlier"), moment("ranking", undefined, "1d"), moment("loop", "2026-12-26T01:00:00.000Z", "1d")];
    expect(momentsUntil(moments, until).map((m) => m.key)).toEqual(["ranking:7d", "decades:30d", "outlier:7d"]);
  });
});
