import { Suspense } from "react";
import { redirect } from "next/navigation";
import { Ajustes } from "@/components/ajustes/ajustes";
import { currentSession } from "@/lib/security/session";

/**
 * O Next exige um limite de Suspense em volta de useSearchParams — é por
 * ele que chega o resultado do callback do Spotify. Os ajustes são do dono.
 */
export default async function SettingsPage() {
  if ((await currentSession())?.role === "visitor") redirect("/classicos");
  return (
    <Suspense fallback={null}>
      <Ajustes />
    </Suspense>
  );
}
