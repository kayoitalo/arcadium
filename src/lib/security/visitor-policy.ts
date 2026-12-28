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

/** O "agora" de quem lê: pra visita, horas atrás. As telas de números param aí, como o histórico. */
export const readingNow = (visitor: boolean, now = Date.now()) => new Date(visitor ? now - VISITOR_HISTORY_DELAY_MS : now);

const clean = (pathname: string) => pathname.replace(/\/+$/, "") || "/";

export function visitorMayCall(method: string, pathname: string): boolean {
  const path = clean(pathname);
  if (method === "GET" || method === "HEAD") return READS.has(path) || READ_PATTERNS.some((pattern) => pattern.test(path));
  if (method === "POST") return LOOKUPS.has(path);
  return false;
}

/**
 * O que um amigo convidado pode chamar: só o Clássico, na conta dele. Também
 * fechado por padrão. Lê a folha (e as capas pelo espelho) e escreve nela:
 * o caderno, a nota, as favoritas e o "ouvi". Fica de fora o resto do app,
 * que é a escuta do dono, e o Spotify do Clássico, que pede a conta da pessoa
 * (o login com Spotify dos amigos é um passo depois).
 */
const FRIEND_READS = new Set(["/api/classics", "/api/cover"]);
const FRIEND_WRITES = new Set(["/api/classics"]);

export function friendMayCall(method: string, pathname: string): boolean {
  const path = clean(pathname);
  if (method === "GET" || method === "HEAD") return FRIEND_READS.has(path);
  if (method === "POST") return FRIEND_WRITES.has(path);
  return false;
}
