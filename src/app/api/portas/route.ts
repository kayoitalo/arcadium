import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { fail, json, serverError } from "@/lib/http/api";
import { portaDoLeitor, portasDoDia } from "@/modules/classics/application/portas";
import { ItunesPreviewAdapter } from "@/modules/recommendations/infrastructure/itunes-preview-adapter";
import { CollectionService } from "@/modules/recommendations/application/collection-service";
import { discoveryError } from "@/modules/recommendations/infrastructure/api-error";

export const dynamic = "force-dynamic";
const id = z.string().min(3).max(100);
const body = z.object({ id, guardada: z.boolean() }).strict();

/** As portas de um disco amado: o do dia, ou o de `?disco=`. Com `?trecho=`, a prévia do que está atrás de uma delas. */
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const params = new URL(request.url).searchParams, trecho = params.get("trecho");
  try {
    if (trecho === null) return json({ portas: await portasDoDia(access.userId, params.get("disco")) });
    const porta = id.safeParse(trecho).success ? await portaDoLeitor(access.userId, trecho) : null;
    if (!porta) return fail("Essa porta não abriu.", 404);
    return json({ url: (await new ItunesPreviewAdapter().findPreview(porta.artista, porta.titulo, { anyEdition: true }))?.url ?? null });
  } catch (error) { return serverError("portas", error, "As portas não abriram agora."); }
}

/** Guarda na coleção a faixa que está atrás da porta, ou tira. */
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Porta inválida.", 400);
  try {
    const porta = await portaDoLeitor(access.userId, parsed.data.id);
    if (!porta) return fail("Essa porta não abriu.", 404);
    const faixa = { id: parsed.data.id, artistName: porta.artista, trackName: porta.titulo, action: "saved" as const }, colecao = new CollectionService();
    await (parsed.data.guardada ? colecao.keep(access.userId, faixa) : colecao.remove(access.userId, faixa));
    return json({ guardada: parsed.data.guardada });
  } catch (error) { return discoveryError(error); }
}
