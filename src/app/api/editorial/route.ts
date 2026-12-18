import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { prisma } from "@/lib/db/prisma";
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  try { return json({ topics: await prisma.editorialMemory.findMany({ where: { userId: access.userId, dismissed: true }, orderBy: { createdAt: "desc" }, take: 200, select: { key: true, headline: true } }) }); }
  catch { return fail("Não consegui abrir os assuntos silenciados.", 503); }
}
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = z.object({ key: z.string().regex(/^[a-f0-9]{64}$/), action: z.enum(["SEEN", "DISMISS", "RESTORE"]), version: z.number().int().nonnegative().optional() }).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Assunto inválido.", 400);
  try {
    if (parsed.data.action === "SEEN" && parsed.data.version === undefined) return fail("Reabra a conversa para registrar esta leitura.", 409);
    const result = await prisma.editorialMemory.updateMany({ where: { userId: access.userId, key: parsed.data.key, ...(parsed.data.action === "SEEN" ? { version: parsed.data.version } : {}) }, data: parsed.data.action === "SEEN" ? { seenAt: new Date() }
      : parsed.data.action === "DISMISS" ? { dismissed: true } : { dismissed: false, seenAt: null, version: { increment: 1 } } });
    return json({ success: result.count > 0 }, { status: result.count ? 200 : 404 });
  } catch { return fail("Não consegui guardar essa escolha. Tente novamente.", 503); }
}
