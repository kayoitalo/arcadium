import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { createInvite, INVITE_DAYS, INVITE_LABEL_MAX, listInvites, revokeInvite } from "@/lib/security/visitor-invite";
import { classicoDosAmigos } from "@/modules/classics/application/amigos";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "private, no-store" };
const create = z.object({
  label: z.string().trim().min(1).max(INVITE_LABEL_MAX),
  days: z.union([z.literal(INVITE_DAYS[0]), z.literal(INVITE_DAYS[1]), z.literal(INVITE_DAYS[2]), z.null()]),
  /** visita lê a conta do dono; amigo ganha conta própria, com o Clássico dele */
  kind: z.enum(["visita", "amigo"]).default("visita"),
}).strict();
const revoke = z.object({ id: z.uuid() }).strict();

/** Os convites do dono, com o pé em que anda o Clássico de cada amigo. Visita e amigo não chegam aqui: a política deles não lista esta rota. */
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  try {
    const invites = await listInvites(access.userId);
    return NextResponse.json({ invites, amigos: await classicoDosAmigos(access.userId).catch(() => ({})) }, { headers });
  }
  catch { return NextResponse.json({ error: "Não consegui ler os convites." }, { status: 503, headers }); }
}

/** Um link novo. O endereço completo só sai nesta resposta: o banco guarda o digest. */
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = create.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Dá um nome pro convite e escolhe a validade." }, { status: 400, headers });
  try {
    const { token, invite } = await createInvite(access.userId, parsed.data.label, parsed.data.days, new Date(), parsed.data.kind);
    return NextResponse.json({ invite, path: `/v/${token}` }, { status: 201, headers });
  } catch { return NextResponse.json({ error: "Não consegui criar o convite." }, { status: 503, headers }); }
}

/** Revoga o convite e derruba as visitas abertas por ele. */
export async function DELETE(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = revoke.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Convite inválido." }, { status: 400, headers });
  try {
    return await revokeInvite(access.userId, parsed.data.id)
      ? NextResponse.json({ revoked: true }, { headers })
      : NextResponse.json({ error: "Esse convite já estava fechado." }, { status: 404, headers });
  } catch { return NextResponse.json({ error: "Não consegui revogar agora." }, { status: 503, headers }); }
}
