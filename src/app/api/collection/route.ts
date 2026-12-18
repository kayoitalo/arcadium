import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { CollectionService } from "@/modules/recommendations/application/collection-service";
import { discoveryError } from "@/modules/recommendations/infrastructure/api-error";
import { privateDownloadFailure } from "@/lib/http/private-download";

const name = z.string().min(1).max(1000).refine((value) => Boolean(value.trim()), "Nome vazio");
const item = z.object({ id: z.string().min(1).max(200), artistName: name,
  trackName: name, action: z.enum(["liked", "saved"]) }).strict();
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return privateDownloadFailure(request, access.response);
  try {
    const items = await new CollectionService().list(access.userId);
    if (new URL(request.url).searchParams.get("download") === "1") return json({ exportedAt: new Date().toISOString(), items },
      { headers: { "Content-Disposition": 'attachment; filename="arcadium-colecao.json"' } });
    return json({ items });
  }
  catch (error) { return discoveryError(error); }
}
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = z.object({ items: z.array(item).max(200) }).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Lista local inválida.", 400);
  try { return json(await new CollectionService().importLocal(access.userId, parsed.data.items)); }
  catch (error) { return discoveryError(error); }
}
export async function DELETE(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = item.pick({ artistName: true, trackName: true }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Faixa inválida.", 400);
  try { await new CollectionService().remove(access.userId, parsed.data); return json({ success: true }); }
  catch (error) { return discoveryError(error); }
}
