/**
 * O que um visitante pode chamar. Fechado por padrão: rota nova fica só com
 * o dono até entrar aqui de propósito (o teste das rotas cobra a decisão).
 *
 * Fica de fora o que custa cota ou provedor por conta do dono (sync,
 * enriquecimento, IA, buscas do descobrir), o que muda o estado dele (notas,
 * favoritas, feedback, assuntos silenciados), o que exporta dados e o que
 * mostra a escuta ao vivo (tocando agora, Spotify da conta).
 */
const READS = new Set([
  "/api/ai/lines",
  "/api/classics",
  "/api/conversation",
  "/api/cover",
  "/api/genre-movers",
  "/api/genre-race",
  "/api/history",
  "/api/month-covers",
  "/api/overview",
  "/api/portrait",
  "/api/portrait/trilha",
  "/api/user/preferences",
  "/api/year",
]);

/** Leituras com parâmetro no caminho. */
const READ_PATTERNS = [/^\/api\/preview\/[^/]+$/];

/**
 * POST que só lê: achar a foto de um artista grava no cache global de
 * artistas, nunca no estado do dono, e passa pelo limite do visitante.
 */
const LOOKUPS = new Set(["/api/artist-portrait"]);

/** Na visita, o histórico só mostra o que tocou antes disso: nada de saber o que o dono ouve agora. */
export const VISITOR_HISTORY_DELAY_MS = 12 * 60 * 60 * 1000;

export function visitorMayCall(method: string, pathname: string): boolean {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (method === "GET" || method === "HEAD") return READS.has(path) || READ_PATTERNS.some((pattern) => pattern.test(path));
  if (method === "POST") return LOOKUPS.has(path);
  return false;
}
