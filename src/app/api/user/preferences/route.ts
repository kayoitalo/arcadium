import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail, readJson } from "@/lib/http/api";
import { prisma } from "@/lib/db/prisma";
import { ADDRESS_STYLES } from "@/modules/ai-analysis/domain/ai-analysis.types";

export const dynamic = "force-dynamic";

const updateSchema = z.object({ addressAs: z.enum(ADDRESS_STYLES) });

/** As preferências de conversa: por enquanto, como os textos tratam a pessoa. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const user = await prisma.user.findUnique({ where: { id: access.userId }, select: { addressAs: true } });
  return json({ addressAs: user?.addressAs ?? "neutro" });
}

export async function PUT(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const body = await readJson(request, updateSchema);
  if (!body) return fail("Tratamento inválido.", 400);
  await prisma.user.update({ where: { id: access.userId }, data: { addressAs: body.addressAs } });
  return json({ addressAs: body.addressAs });
}
