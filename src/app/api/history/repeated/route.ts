import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { PRIVATE_HEADERS, fail, json, serverError } from "@/lib/http/api";
import { privateDownloadFailure } from "@/lib/http/private-download";
import { exportRepeatedPlays, loadRepeatedPlays, removeRepeatedPlays } from "@/modules/listening/application/repeated-plays";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Quantas audições entraram em dobro; com `?download=1`, a lista delas. Não muda nada. */
export async function GET(request: Request) {
  const download = new URL(request.url).searchParams.get("download") === "1";
  const access = await authorizeApi(request);
  if (access.response) return download ? privateDownloadFailure(request, access.response, true) : access.response;
  try {
    if (!download) return json(await loadRepeatedPlays(access.userId));
    const data = await exportRepeatedPlays(access.userId);
    return new Response(JSON.stringify(data, null, 2), {
      headers: { ...PRIVATE_HEADERS, "Content-Type": "application/json", "Content-Disposition": `attachment; filename="arcadium_copias_${data.exportedAt.slice(0, 10)}.json"` },
    });
  } catch (error) {
    return serverError("history.repeated", error, "Não consegui conferir as audições em dobro.");
  }
}

const removal = z.object({ expected: z.number().int().positive() });

/** Tira as cópias que a pessoa acabou de ver, e só se a conta não mudou. */
export async function DELETE(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const parsed = removal.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Confere a conta antes de tirar as cópias.", 400);
  try {
    const outcome = await removeRepeatedPlays(access.userId, parsed.data.expected);
    if (outcome.status === "syncing") return fail("Tem uma busca em andamento. Espera ela terminar.", 409);
    if (outcome.status === "changed") return fail("A conta mudou desde que eu te mostrei. Confere de novo.", 409);
    return json({ removed: outcome.removed });
  } catch (error) {
    return serverError("history.repeated", error, "Não consegui tirar as cópias.");
  }
}
