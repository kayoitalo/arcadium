import type { ClassicsView } from "@/modules/classics/application/classics-view";
import { chaveDoDia } from "@/modules/classics/domain/calendar";

/*
 * A passagem do jornal pra Sala: o jornal já tem a folha de hoje na mão e
 * entrega pra Sala na porta, então ela abre no escuro com a capa no lugar,
 * sem o "acendendo a sala…" no meio. Vale por pouco tempo e some quando a
 * Sala abre; depois ela busca do servidor como sempre.
 */
let chegada: { view: ClassicsView; em: number } | null = null;
const VALE_MS = 20_000;

export function entregaNaPorta(view: ClassicsView) {
  chegada = { view, em: Date.now() };
}

/** A folha entregue na porta, se ainda vale. Só lê: quem recebe esquece depois, com a sala já aberta. */
export function recebeNaPorta(): ClassicsView | null {
  return chegada && Date.now() - chegada.em < VALE_MS ? chegada.view : null;
}

export function esqueceNaPorta() {
  chegada = null;
}

/*
 * A última folha do dia, guardada neste aparelho: volta pra aba e ela já está
 * ali. A Sala também lê, pra saber se a capa que volta pro jornal vai cair
 * no lugar dela (a folha que abre é a desta capa).
 */
// o número muda quando a folha muda de forma: a guardada por uma versão antiga não abre na nova
const FOLHA_KEY = "arcadium:classicos:folha:3";
/** O dia do Clássico neste aparelho, AAAA-MM-DD, com a mesma virada do servidor. */
const hojeAqui = () => chaveDoDia(Intl.DateTimeFormat().resolvedOptions().timeZone)(Date.now() / 1000);
/** A folha do amigo guarda noutra gaveta: no mesmo aparelho, um não vê, nem por um instante, o jornal do outro. */
const gaveta = (amigo: boolean) => (amigo ? `${FOLHA_KEY}:amigo` : FOLHA_KEY);

/** A folha guardada, se ainda é a de hoje: de outro dia, mostrar seria mentir a manchete. */
export function lerFolha(amigo: boolean): ClassicsView | null {
  try {
    const guardada = JSON.parse(window.localStorage.getItem(gaveta(amigo)) ?? "null") as ClassicsView | null;
    return guardada?.month?.hoje === hojeAqui() && guardada.today?.dayKey ? guardada : null;
  } catch { return null; }
}
export function guardarFolha(view: ClassicsView, amigo: boolean) {
  try { window.localStorage.setItem(gaveta(amigo), JSON.stringify(view)); } catch { /* aparelho sem espaço: só não guarda */ }
}
