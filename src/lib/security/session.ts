import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db/prisma";

export const SESSION_COOKIE = "grooveyard_session";
export const SESSION_SECONDS = 7 * 24 * 60 * 60;
/** A visita dura um dia: o link continua valendo pra entrar de novo. */
export const VISITOR_SESSION_SECONDS = 24 * 60 * 60;
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export type SessionRole = "owner" | "visitor";

export function authConfigured(): boolean {
  return Boolean(process.env.AUTH_USER_ID && /^scrypt:[a-f0-9]{32}:[a-f0-9]{128}$/.test(process.env.AUTH_PASSWORD_HASH ?? ""));
}

/** Um convite vale enquanto não foi revogado nem venceu. */
export function inviteUsable(invite: { revokedAt: Date | null; expiresAt: Date | null } | null, now = new Date()): boolean {
  return Boolean(invite && !invite.revokedAt && (!invite.expiresAt || invite.expiresAt > now));
}

export async function currentSession() {
  if (!authConfigured()) return null;
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  const session = await prisma.appSession.findUnique({
    where: { tokenHash: tokenHash(token) }, include: { user: true, invite: true },
  });
  const now = new Date();
  if (!session || session.expiresAt <= now ||
    session.userId !== process.env.AUTH_USER_ID ||
    session.credentialVersion !== tokenHash(process.env.AUTH_PASSWORD_HASH!)) return null;
  // revogar ou vencer o convite derruba a visita na hora, sem esperar a sessão expirar
  if (session.inviteId && !inviteUsable(session.invite, now)) return null;
  const role: SessionRole = session.inviteId ? "visitor" : "owner";
  return { ...session, role };
}

/** Sem convite, a sessão do dono; com convite, a visita, que nunca passa da validade dele. */
export async function createSession(userId: string, invite?: { id: string; expiresAt: Date | null }) {
  const token = randomBytes(32).toString("hex");
  const seconds = invite ? VISITOR_SESSION_SECONDS : SESSION_SECONDS;
  const expiresAt = new Date(Math.min(Date.now() + seconds * 1000, invite?.expiresAt?.getTime() ?? Infinity));
  await prisma.appSession.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await prisma.appSession.create({ data: {
    tokenHash: tokenHash(token), userId,
    credentialVersion: tokenHash(process.env.AUTH_PASSWORD_HASH!),
    expiresAt, inviteId: invite?.id ?? null,
  } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "lax", path: "/", maxAge: Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000)),
  });
}

export async function deleteSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.appSession.deleteMany({ where: { tokenHash: tokenHash(token) } });
  jar.delete(SESSION_COOKIE);
}
