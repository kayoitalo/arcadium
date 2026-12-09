import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { ClassicsService } from "@/modules/classics/application/classics-service";
import { CLASSIC_GENRES } from "@/modules/classics/domain/catalog";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("GENRE"), genre: z.enum(CLASSIC_GENRES) }).strict(),
  z.object({ action: z.literal("STORY") }).strict(),
  z.object({ action: z.literal("SHUFFLE") }).strict(),
]);

/** O jornal do dia: o disco, o progresso pelo histórico, o mês, as coleções e as edições anteriores. */
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  try {
    return NextResponse.json(await new ClassicsService().view(access.userId), { headers });
  } catch (error) {
    console.error("Classics API error:", error);
    return NextResponse.json({ error: "O jornal não saiu agora. Tenta de novo em instantes." }, { status: 500, headers });
  }
}

/** Escolher o caderno de amanhã, sortear outro disco pra hoje (antes de começar), ou pedir a matéria do dia ao Gemini (uma vez por dia). */
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Escolha um caderno." }, { status: 400, headers });
  try {
    const service = new ClassicsService();
    if (parsed.data.action === "GENRE") await service.chooseGenre(access.userId, parsed.data.genre);
    else if (parsed.data.action === "SHUFFLE") await service.shuffle(access.userId);
    else await service.writeStory(access.userId);
    return NextResponse.json(await service.view(access.userId), { headers });
  } catch (error) {
    console.error("Classics API error:", error);
    return NextResponse.json({ error: "Não deu pra salvar agora." }, { status: 500, headers });
  }
}
