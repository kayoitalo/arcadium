import { AppShell } from "@/components/layout/app-shell";
import { redirect } from "next/navigation";
import { currentSession } from "@/lib/security/session";
import { SelectionProvider } from "@/components/descobertas/selection-provider";
import { VisitaProvider } from "@/components/layout/visita";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await currentSession();
  if (!session) redirect("/login");
  const visita = session.role === "visitor" ? { dono: session.user.displayName?.trim() || null } : null;
  // a coleção é do descobrir, que a visita não abre: sem ela, nenhuma leitura de coleção que daria 403
  return (
    <VisitaProvider visita={visita}>
      {visita ? <AppShell>{children}</AppShell>
        : <SelectionProvider key={session.userId} userId={session.userId}><AppShell>{children}</AppShell></SelectionProvider>}
    </VisitaProvider>
  );
}
