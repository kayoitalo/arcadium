import type { ClassicsView } from "@/modules/classics/application/classics-service";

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
