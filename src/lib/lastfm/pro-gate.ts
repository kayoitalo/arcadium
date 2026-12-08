/**
 * Desde 1º de dezembro de 2026 o Last.fm só responde a leitura se o dono da
 * chave da API tiver Pro ativo: erro 33 ("Pro Required"), às vezes com HTTP
 * 403, às vezes com 200 e o erro no corpo. Não passa sozinho, então, quando
 * um adaptador esbarra nele, todos param de chamar por um tempo em vez de
 * cada um gastar a sua tentativa e cair calado.
 */
export const LASTFM_PRO_REQUIRED = 33;

/** Quanto tempo esperar antes de perguntar de novo: assinar o Pro destrava sem precisar de deploy. */
const PAUSE_MS = 6 * 60 * 60 * 1000;

let pausedUntil = 0;

/** O corpo ou o texto da resposta diz que é o bloqueio do Pro? */
export function isLastFmProRequired(status: number, body: unknown, raw = ""): boolean {
  const error = body && typeof body === "object" ? (body as { error?: unknown; message?: unknown }) : null;
  const code = typeof error?.error === "number" ? error.error : Number(error?.error);
  const message = typeof error?.message === "string" ? error.message : "";
  if (code === LASTFM_PRO_REQUIRED) return true;
  if (Number.isFinite(code) && /pro required/i.test(message)) return true;
  // corpo sem o formato de erro deles: só numa resposta que já é de erro o texto vale como pista
  return status >= 400 && /pro required/i.test(raw);
}

/**
 * Lê o corpo uma vez só, como JSON quando dá, e já avisa os outros
 * adaptadores se for o bloqueio do Pro. Devolve o corpo pra quem chamou.
 */
export async function readLastFmBody(response: Pick<Response, "status"> & Partial<Pick<Response, "text" | "json">>): Promise<{ body: unknown; proRequired: boolean }> {
  let text = "";
  let body: unknown = null;
  if (typeof response.text === "function") {
    text = await response.text().catch(() => "");
    try { body = JSON.parse(text); } catch { /* corpo que não é JSON */ }
  } else if (typeof response.json === "function") {
    body = await response.json().catch(() => null);
  }
  const proRequired = isLastFmProRequired(response.status, body, text);
  if (proRequired) markLastFmProRequired();
  return { body, proRequired };
}

/** Um adaptador esbarrou no Pro: os outros nem tentam até a pausa passar. */
export function markLastFmProRequired(now = Date.now()): void {
  if (pausedUntil <= now) console.warn("[Last.fm] leitura bloqueada: a chave da API precisa de Pro (erro 33). Pausando as chamadas por 6h.");
  pausedUntil = now + PAUSE_MS;
}

/** Vale a pena chamar o Last.fm agora? */
export function lastFmReadsPaused(now = Date.now()): boolean {
  return pausedUntil > now;
}

/** Só pros testes. */
export function resetLastFmProGate(): void {
  pausedUntil = 0;
}
