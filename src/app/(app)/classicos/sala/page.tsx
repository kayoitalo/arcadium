import { Sala } from "@/components/classicos/sala";
import { isDayKey } from "@/modules/classics/application/classics-service";

/** A Sala de Escuta: o disco de hoje no escuro; com `?dia=`, um disco que já passou, pra reouvir. */
export default async function SalaPage({ searchParams }: { searchParams: Promise<{ dia?: string; slot?: string }> }) {
  const params = await searchParams;
  const dia = params.dia && isDayKey(params.dia) ? params.dia : null;
  const slot = params.slot !== undefined && /^\d$/.test(params.slot) ? Number(params.slot) : null;
  return <Sala dia={dia} slot={slot} />;
}
