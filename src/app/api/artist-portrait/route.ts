import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail, readJson } from "@/lib/http/api";
import { ArtistPortraitService } from "@/modules/enrichment/application/artist-portrait-service";
import { discoveryError } from "@/modules/recommendations/infrastructure/api-error";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

const portraitRequest = z.object({ artistName: z.string().trim().min(1).max(500) }).strict();

export async function POST(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const input = await readJson(request, portraitRequest);
  if (!input) return fail("Escolha um artista do teu histórico.", 400);
  try {
    return json(await new ArtistPortraitService().load(access.userId, input.artistName));
  } catch (error) {
    return discoveryError(error);
  }
}
