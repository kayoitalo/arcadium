import { Jornal } from "@/components/classicos/jornal";
import { isDayKey } from "@/modules/classics/domain/calendar";

/** A jornada dos clássicos: um disco por dia, ouvido do começo ao fim, contado num jornal. Com `?dia=`, abre numa edição que já passou. */
export default async function ClassicsPage({ searchParams }: { searchParams: Promise<{ dia?: string | string[]; slot?: string | string[] }> }) {
  const { dia, slot } = await searchParams;
  return <Jornal abrirEm={typeof dia === "string" && isDayKey(dia) ? { dayKey: dia, slot: slot === "1" ? 1 : undefined } : undefined} />;
}
