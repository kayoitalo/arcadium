import { readdirSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { friendMayCall, visitorMayCall } from "./visitor-policy";

/**
 * Cada rota e cada método, com a decisão escrita aqui. Rota nova quebra este
 * teste até alguém decidir, de propósito, se a visita chega nela.
 */
const OPEN_TO_VISITORS = new Set([
  "GET /api/ai/lines", "GET /api/classics", "GET /api/conversation", "GET /api/cover", "GET /api/genre-movers", "GET /api/genre-race",
  "GET /api/history", "GET /api/month-covers", "GET /api/overview", "GET /api/portrait", "GET /api/portrait/trilha",
  "GET /api/preview/[trackId]", "GET /api/user/preferences", "GET /api/year", "POST /api/artist-portrait",
]);

const app = fileURLToPath(new URL("../../app", import.meta.url));
const files = readdirSync(join(app, "api"), { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith(`${sep}route.ts`) || file === "route.ts");
const routes = files.flatMap((file) => {
  const path = `/${relative(app, join(app, "api", file)).split(sep).join("/")}`.replace(/\/route\.ts$/, "");
  return [...readFileSync(join(app, "api", file), "utf8").matchAll(/export async function (GET|POST|PUT|PATCH|DELETE)\b/g)].map(([, method]) => ({ method, path }));
});

/** O amigo convidado: só o Clássico, na conta dele, e as capas pelo espelho. */
const OPEN_TO_FRIENDS = new Set(["GET /api/classics", "POST /api/classics", "GET /api/cover"]);

describe("o que o amigo alcança", () => {
  for (const { method, path } of routes) {
    if (path.startsWith("/api/auth/")) continue;
    const key = `${method} ${path}`;
    it(`${key}: ${OPEN_TO_FRIENDS.has(key) ? "aberta" : "fechada"}`, () => {
      expect(friendMayCall(method, path.replace(/\[[^\]]+\]/g, "x"))).toBe(OPEN_TO_FRIENDS.has(key));
    });
  }
  it("não lista rota que não existe, nem abre o Spotify do Clássico", () => {
    const existing = new Set(routes.map(({ method, path }) => `${method} ${path}`));
    for (const key of OPEN_TO_FRIENDS) expect(existing.has(key), key).toBe(true);
    expect(friendMayCall("GET", "/api/classics/spotify")).toBe(false);
    expect(friendMayCall("POST", "/api/classics/spotify")).toBe(false);
    expect(friendMayCall("DELETE", "/api/classics")).toBe(false);
  });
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
