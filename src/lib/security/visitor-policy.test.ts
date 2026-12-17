import { describe, expect, it } from "vitest";
import { visitorMayCall } from "./visitor-policy";

declare global {
  interface ImportMeta {
    glob(pattern: string, options?: { query?: string; import?: string; eager?: boolean }): Record<string, unknown>;
  }
}

/**
 * Cada rota e cada método, com a decisão escrita aqui. Rota nova quebra este
 * teste até alguém decidir, de propósito, se a visita chega nela.
 */
const OPEN_TO_VISITORS = new Set([
  "GET /api/ai/lines", "GET /api/classics", "GET /api/conversation", "GET /api/cover", "GET /api/genre-movers", "GET /api/genre-race",
  "GET /api/history", "GET /api/month-covers", "GET /api/overview", "GET /api/portrait", "GET /api/portrait/trilha",
  "GET /api/preview/[trackId]", "GET /api/user/preferences", "GET /api/year", "POST /api/artist-portrait",
]);

const sources = import.meta.glob("../../app/api/**/route.ts", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const routes = Object.entries(sources).flatMap(([file, source]) => {
  const path = file.replace("../../app", "").replace(/\/route\.ts$/, "");
  return [...source.matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\b/g)].map(([, method]) => ({ method, path }));
});

describe("o que a visita alcança", () => {
  it("acha as rotas da API", () => expect(routes.length).toBeGreaterThan(40));

  for (const { method, path } of routes) {
    if (path.startsWith("/api/auth/")) continue;
    const key = `${method} ${path}`;
    it(`${key}: ${OPEN_TO_VISITORS.has(key) ? "aberta" : "só do dono"}`, () => {
      expect(visitorMayCall(method, path.replace(/\[[^\]]+\]/g, "x"))).toBe(OPEN_TO_VISITORS.has(key));
    });
  }

  it("não lista rota que não existe", () => {
    const existing = new Set(routes.map(({ method, path }) => `${method} ${path}`));
    for (const key of OPEN_TO_VISITORS) expect(existing.has(key), key).toBe(true);
  });

  it("não se engana com barra no fim nem com caminho parecido", () => {
    expect(visitorMayCall("GET", "/api/classics/")).toBe(true);
    expect(visitorMayCall("GET", "/api/classics/spotify")).toBe(false);
    expect(visitorMayCall("GET", "/api/preview/a/b")).toBe(false);
    expect(visitorMayCall("OPTIONS", "/api/classics")).toBe(false);
  });
});
