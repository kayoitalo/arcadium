import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { ClassicsService } from "@/modules/classics/application/classics-service";
import { spotifyPlayAlbum, spotifySaveAlbum } from "@/modules/spotify/application/spotify-player";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("PLAY"), slot: z.number().int().min(0).max(9).optional(), position: z.number().int().min(0).max(99).optional() }).strict(),
  z.object({ action: z.literal("SAVE"), slot: z.number().int().min(0).max(9).optional() }).strict(),
]);

/**
 * O que toca agora no Spotify, contra a edição aberta na folha (`?slot=`):
 * { noAr: null } quando nada dele toca. Não deu pra ler o Spotify é 502, pra
 * folha não confundir com "parou de tocar".
 */
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const slot = z.coerce.number().int().min(0).max(9).optional().safeParse(new URL(request.url).searchParams.get("slot") ?? undefined);
  if (!slot.success) return NextResponse.json({ error: "Pedido inválido." }, { status: 400, headers });
  try {
    return NextResponse.json({ noAr: await new ClassicsService().noAr(access.userId, slot.data) }, { headers });
  } catch (error) {
    console.error("Classics Spotify API error:", error);
    return NextResponse.json({ error: "O Spotify não respondeu agora." }, { status: 502, headers });
  }
}

/**
 * Tocar o disco da edição aberta (`slot`) no Spotify da pessoa (a partir de
 * uma faixa), ou guardar ele na biblioteca dela. Tocar sem aparelho aberto ou sem Premium
 * volta dizendo isso, e a folha abre o disco no Spotify.
 */
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pedido inválido." }, { status: 400, headers });
  try {
    const disco = await new ClassicsService().discoNoSpotify(access.userId, parsed.data.slot);
    if (!disco) return NextResponse.json({ error: "Esse disco não está no Spotify." }, { status: 404, headers });
    if (parsed.data.action === "PLAY") return NextResponse.json({ outcome: await spotifyPlayAlbum(access.userId, disco.uri, parsed.data.position ?? 0, disco.faixas[parsed.data.position ?? 0]), url: disco.url }, { headers });
    return NextResponse.json({ saved: await spotifySaveAlbum(access.userId, disco.uri), url: disco.url }, { headers });
  } catch (error) {
    console.error("Classics Spotify API error:", error);
    return NextResponse.json({ error: "O Spotify não respondeu agora." }, { status: 502, headers });
  }
}
