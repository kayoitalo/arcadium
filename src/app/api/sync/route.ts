import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail, serverError } from "@/lib/http/api";
import { LastFmProRequiredError } from "@/modules/listening/infrastructure/lastfm-adapter";
import { loadSyncStatus, syncHistory } from "@/modules/listening/application/history-source";

/** O usuário do Last.fm vem de quem chama; o do ListenBrainz vem da configuração, então o corpo pode vir sem ele. */
const syncRequest = z.object({ username: z.string().trim().min(1).max(100).optional() });

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  try {
    return json(await loadSyncStatus(access.userId));
  } catch (error) {
    return serverError("sync", error, "Não consegui ler o estado do histórico.", 503);
  }
}

export async function POST(request: Request) {
  const access = await authorizeApi(request, true);
  if (access.response) return access.response;
  const parsed = syncRequest.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return fail("Usuário do Last.fm inválido.", 400);
  try {
    const result = await syncHistory(access.userId, parsed.data.username);
    return result ? json(result) : fail("Me diz o usuário do Last.fm.", 400);
  } catch (error) {
    // o Last.fm cobrando Pro não é pane do app: 503 com o motivo, pro cron e pra tela dizerem o que é
    if (error instanceof LastFmProRequiredError) {
      console.warn("[sync] Last.fm exige Pro do dono da chave");
      return fail(error.message, 503, { code: error.code });
    }
    return serverError("sync", error, "Não consegui buscar o histórico agora.");
  }
}
