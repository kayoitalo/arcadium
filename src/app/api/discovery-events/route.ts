import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { prisma } from "@/lib/db/prisma";
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = z.object({ itemId: z.string().min(1).max(100), requestKey: z.uuid() }).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Evento inválido.", 400);
  try {
    const item = await prisma.recommendationItem.findFirst({ where: { id: parsed.data.itemId, session: { userId: access.userId } }, select: { id: true, previewUrl: true } });
    if (!item?.previewUrl) return fail("Prévia não encontrada nesta conta.", 404);
    const previous = await prisma.discoveryEvent.findUnique({ where: { userId_requestKey: { userId: access.userId, requestKey: parsed.data.requestKey } } });
    if (previous && previous.itemId !== item.id) return fail("A chave já pertence a outra prévia.", 409);
    const saved = await prisma.discoveryEvent.upsert({ where: { userId_requestKey: { userId: access.userId, requestKey: parsed.data.requestKey } },
      create: { userId: access.userId, itemId: item.id, requestKey: parsed.data.requestKey }, update: {}, select: { itemId: true } });
    if (saved.itemId !== item.id) return fail("A chave já pertence a outra prévia.", 409);
    return json({ success: true });
  } catch { return fail("Não consegui registrar o início da prévia.", 503); }
}
