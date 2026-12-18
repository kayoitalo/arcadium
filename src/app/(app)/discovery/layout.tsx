import { redirect } from "next/navigation";
import { DiscoveryNavigationCurrent } from "@/components/descobertas/discovery-navigation";
import { weeklyEnabled } from "@/modules/recommendations/domain/weekly-journey";
import { currentSession } from "@/lib/security/session";

/** O descobrir busca em provedores e aprende com cada resposta: fica com o dono, a visita e o amigo voltam pro clássico. */
export default async function DiscoveryLayout({ children }: { children: React.ReactNode }) {
  if ((await currentSession())?.role !== "owner") redirect("/classicos");
  return <><DiscoveryNavigationCurrent showWeekly={weeklyEnabled()} />{children}</>;
}
