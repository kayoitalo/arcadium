import { randomBytes, randomUUID } from "node:crypto";
import { prisma } from "@/lib/db/prisma";
import { inviteUsable, tokenHash } from "./session";

/** O link carrega 256 bits; o banco guarda só o digest, como nas sessões. */
const TOKEN = /^[A-Za-z0-9_-]{43}$/;
export const INVITE_LABEL_MAX = 60;
/** Quanto tempo o link vale: um dia, uma semana, um mês, ou até ser revogado (o da vitrine do portfólio). */
export const INVITE_DAYS = [1, 7, 30] as const;
/** visita: lê a conta do dono. amigo: o Clássico próprio, numa conta criada pelo convite. */
export type InviteKind = "visita" | "amigo";
/** O e-mail da conta do amigo: único, sem caixa de entrada (`.invalid` nunca resolve), e sem nada de quem é a pessoa. */
export const guestEmail = (id: string) => `amigo-${id}@convidado.arcadium.invalid`;

export interface InviteSummary {
  id: string;
  label: string;
  kind: InviteKind;
  createdAt: string;
  expiresAt: string | null;
  lastUsedAt: string | null;
  visits: number;
  active: boolean;
}

export const isInviteToken = (token: string) => TOKEN.test(token);

type InviteRow = { id: string; label: string; guestUserId: string | null; createdAt: Date; expiresAt: Date | null; lastUsedAt: Date | null; visits: number; revokedAt: Date | null };
const summary = (invite: InviteRow, now: Date): InviteSummary => ({
  id: invite.id, label: invite.label, kind: invite.guestUserId ? "amigo" : "visita", createdAt: invite.createdAt.toISOString(),
  expiresAt: invite.expiresAt?.toISOString() ?? null, lastUsedAt: invite.lastUsedAt?.toISOString() ?? null,
  visits: invite.visits, active: inviteUsable(invite, now),
});

/**
 * Um link novo. O de amigo cria junto a conta dele, no fuso do dono e com o
 * nome do convite: o Clássico do amigo mora nela, e nada dele toca na do dono.
 */
export async function createInvite(userId: string, label: string, days: number | null, now = new Date(), kind: InviteKind = "visita"): Promise<{ token: string; invite: InviteSummary }> {
  const token = randomBytes(32).toString("base64url");
  const name = label.trim().slice(0, INVITE_LABEL_MAX) || (kind === "amigo" ? "amigo" : "convite");
  const data = { userId, tokenHash: tokenHash(token), label: name, expiresAt: days ? new Date(now.getTime() + days * 86_400_000) : null };
  const invite = kind === "visita" ? await prisma.visitorInvite.create({ data }) : await prisma.$transaction(async (tx) => {
    const owner = await tx.user.findUnique({ where: { id: userId }, select: { timezone: true } });
    const guest = await tx.user.create({ data: { email: guestEmail(randomUUID()), displayName: name, timezone: owner?.timezone ?? undefined } });
    return tx.visitorInvite.create({ data: { ...data, guestUserId: guest.id } });
  });
  return { token, invite: summary(invite, now) };
}

export async function listInvites(userId: string, now = new Date()): Promise<InviteSummary[]> {
  const rows = await prisma.visitorInvite.findMany({ where: { userId }, orderBy: { createdAt: "desc" }, take: 50 });
  return rows.map((row) => summary(row, now));
}

/** Revogar fecha o link e derruba, na hora, as visitas abertas por ele. O Clássico do amigo fica guardado na conta dele. */
export async function revokeInvite(userId: string, id: string): Promise<boolean> {
  const [revoked] = await prisma.$transaction([
    prisma.visitorInvite.updateMany({ where: { id, userId, revokedAt: null }, data: { revokedAt: new Date() } }),
    // a sessão do amigo está na conta dele, não na do dono: o que prende ela ao dono é o convite
    prisma.appSession.deleteMany({ where: { inviteId: id, invite: { userId } } }),
  ]);
  return revoked.count > 0;
}

/** O convite de um link, se ainda vale e é do dono configurado; nada que diga por que não vale. */
export async function usableInvite(token: string, now = new Date()) {
  if (!isInviteToken(token)) return null;
  const invite = await prisma.visitorInvite.findUnique({
    where: { tokenHash: tokenHash(token) },
    include: { user: { select: { displayName: true } }, guest: { select: { displayName: true } } },
  });
  if (!invite || invite.userId !== process.env.AUTH_USER_ID || !inviteUsable(invite, now)) return null;
  return invite;
}

export async function markInviteUsed(id: string) {
  await prisma.visitorInvite.update({ where: { id }, data: { lastUsedAt: new Date(), visits: { increment: 1 } } });
}
