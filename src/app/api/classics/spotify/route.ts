import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail, serverError } from "@/lib/http/api";
import { ClassicsService } from "@/modules/classics/application/classics-service";
import { isDayKey } from "@/modules/classics/domain/calendar";
import { spotifyPause, spotifyPlayAlbum, spotifyPlayFita, spotifySaveAlbum } from "@/modules/spotify/application/spotify-player";

export const dynamic = "force-dynamic";
const dia = z.string().refine(isDayKey).optional();
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("PLAY"), slot: z.number().int().min(0).max(9).optional(), position: z.number().int().min(0).max(99).optional(), dia }).strict(),
  z.object({ action: z.literal("SAVE"), slot: z.number().int().min(0).max(9).optional(), dia }).strict(),
  z.object({ action: z.literal("PAUSE") }).strict(),
  z.object({ action: z.literal("FITA") }).strict(),
]);

/**
 * O que toca agora no Spotify, contra a edição aberta na folha (`?slot=`),
 * ou na sala (`?dia=` pra um disco que já passou): { noAr: null } quando nada dele toca. Não deu pra ler o Spotify é 502, pra
 * folha não confundir com "parou de tocar".
 */
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const params = new URL(request.url).searchParams;
  const slot = z.coerce.number().int().min(0).max(9).optional().safeParse(params.get("slot") ?? undefined);
  const qual = dia.safeParse(params.get("dia") ?? undefined);
  if (!slot.success || !qual.success) return fail("Pedido inválido.", 400);
  try {
    return json({ noAr: await new ClassicsService().noAr(access.userId, slot.data, new Date(), qual.data) });
  } catch (error) {
    return serverError("classics.spotify", error, "O Spotify não respondeu agora.", 502);
  }
}

/**
 * Tocar o disco da edição aberta (`slot`, e `dia` quando é reouvir um que
 * passou) no Spotify da pessoa (a partir de uma faixa), ou guardar ele na biblioteca dela. Tocar sem aparelho aberto ou sem Premium
 * volta dizendo isso, e a folha abre o disco no Spotify. Pausar vale pra
 * qualquer coisa que toque: é o mesmo botão do visor.
 */
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Pedido inválido.", 400);
  try {
    if (parsed.data.action === "PAUSE") return json({ outcome: await spotifyPause(access.userId) });
    if (parsed.data.action === "FITA") {
      const fita = await new ClassicsService().fitaNoSpotify(access.userId);
      return fita.length ? json({ outcome: await spotifyPlayFita(access.userId, fita) }) : fail("A fita não está no Spotify.", 404);
    }
    const disco = await new ClassicsService().discoNoSpotify(access.userId, parsed.data.slot, new Date(), parsed.data.dia);
    if (!disco) return fail("Esse disco não está no Spotify.", 404);
    if (parsed.data.action === "PLAY") return json({ outcome: await spotifyPlayAlbum(access.userId, disco.uri, parsed.data.position ?? 0, disco.faixas[parsed.data.position ?? 0]), url: disco.url });
    return json({ saved: await spotifySaveAlbum(access.userId, disco.uri), url: disco.url });
  } catch (error) {
    return serverError("classics.spotify", error, "O Spotify não respondeu agora.", 502);
  }
}
