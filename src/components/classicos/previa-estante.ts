"use client";

import { privateFetch } from "@/lib/http/private-fetch";

/**
 * A estante pedida antes da hora: quando a mão chega no "tua estante", o pedido já sai,
 * e a estante abre com ele em vez de esperar o servidor do zero. Vale por 30 s.
 */
type Lida = { ok: boolean; payload: { estante?: unknown; error?: string } | null };
let previa: { em: number; lida: Promise<Lida> } | null = null;

const pede = (): Promise<Lida> =>
  privateFetch("/api/classics?estante", { cache: "no-store" })
    .then(async (response) => ({ ok: response.ok, payload: await response.json().catch(() => null) }))
    .catch(() => ({ ok: false, payload: null }));

export function preparaEstante(): void {
  if (!previa || Date.now() - previa.em > 30_000) previa = { em: Date.now(), lida: pede() };
}

/** A leitura preparada, se ainda vale (e ela é gasta); senão, um pedido novo. */
export function leEstante(): Promise<Lida> {
  const p = previa && Date.now() - previa.em <= 30_000 ? previa.lida : pede();
  previa = null;
  return p;
}
