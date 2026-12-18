import { NextResponse } from "next/server";
import { z } from "zod";
import { authConfigured, createSession, currentSession } from "@/lib/security/session";
import { isTrustedMutation } from "@/lib/security/request-origin";
import { consumeLimit, sweepLimits } from "@/lib/security/rate-limit";
import { markInviteUsed, usableInvite } from "@/lib/security/visitor-invite";

const headers = { "Cache-Control": "no-store" };
const HOUR = 60 * 60 * 1000;
/** Visitas novas por hora: por convite (um link vazado não vira enxurrada) e no total. */
export const ENTRIES_PER_INVITE = 30;
export const ENTRIES_TOTAL = 300;
const body = z.object({ token: z.string().max(64) }).strict();

/** Entrar pelo convite: a visita abre uma sessão só leitura no Arcadium do dono; o amigo, uma sessão na conta dele, só no Clássico. */
export async function POST(request: Request) {
  if (!isTrustedMutation(request)) return NextResponse.json({ error: "Origem não autorizada." }, { status: 403, headers });
  if (!authConfigured()) return NextResponse.json({ error: "O acesso ainda precisa ser configurado pelo dono." }, { status: 503, headers });
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Convite inválido." }, { status: 400, headers });
  try {
    await sweepLimits();
    if (!await consumeLimit("visit-entry", HOUR, ENTRIES_TOTAL)) return NextResponse.json({ error: "Muita gente entrando agora. Tenta daqui a pouco." }, { status: 429, headers: { ...headers, "Retry-After": "3600" } });
    const invite = await usableInvite(parsed.data.token);
    if (!invite) return NextResponse.json({ error: "Esse convite não vale mais." }, { status: 404, headers });
    // o dono abrindo o próprio link não perde a sessão dele
    if ((await currentSession())?.role === "owner") return NextResponse.json({ owner: true }, { headers });
    if (!await consumeLimit(`visit-entry:${invite.id}`, HOUR, ENTRIES_PER_INVITE)) return NextResponse.json({ error: "Esse convite foi usado demais na última hora. Tenta mais tarde." }, { status: 429, headers: { ...headers, "Retry-After": "3600" } });
    // o amigo entra na conta dele, nunca na do dono
    await createSession(invite.guestUserId ?? invite.userId, { id: invite.id, expiresAt: invite.expiresAt, guestUserId: invite.guestUserId });
    await markInviteUsed(invite.id);
    return NextResponse.json({ success: true, amigo: Boolean(invite.guestUserId) }, { headers });
  } catch {
    return NextResponse.json({ error: "Não deu pra abrir a visita agora." }, { status: 503, headers });
  }
}
