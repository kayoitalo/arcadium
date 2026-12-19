import { AppShell } from "@/components/layout/app-shell";
import { redirect } from "next/navigation";
import { currentSession } from "@/lib/security/session";
import { prisma } from "@/lib/db/prisma";
import { SelectionProvider } from "@/components/descobertas/selection-provider";
import { VisitaProvider } from "@/components/layout/visita";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await currentSession();
  if (!session) redirect("/login");
  const visita = session.role === "visitor" ? { dono: session.user.displayName?.trim() || null } : null;
  // o amigo está na conta dele: o nome do dono vem do convite
  const dono = session.role === "friend" && session.invite ? await prisma.user.findUnique({ where: { id: session.invite.userId }, select: { displayName: true } }).catch(() => null) : null;
  const amigo = session.role === "friend" ? { nome: session.user.displayName?.trim() || null, dono: dono?.displayName?.trim() || null, cadernos: session.user.classicCadernos } : null;
  // a coleção é do descobrir, que a visita e o amigo não abrem: o provedor fica (a conversa lê dele), mas sem buscar nada
  return (
    <VisitaProvider visita={visita} amigo={amigo}>
      <SelectionProvider key={session.userId} userId={session.userId} enabled={session.role === "owner"}><AppShell>{children}</AppShell></SelectionProvider>
    </VisitaProvider>
  );
}
