import { NextResponse } from "next/server";
import type { z } from "zod";

/**
 * As peças comuns das rotas da API. Toda resposta com dado da pessoa sai
 * com `private, no-store`: nenhum cache no meio do caminho guarda o
 * histórico de alguém. Quem precisa de outro cabeçalho passa o seu.
 */
export const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" } as const;

export function json(data: unknown, init: ResponseInit = {}): NextResponse {
  return NextResponse.json(data, { ...init, headers: { ...PRIVATE_HEADERS, ...init.headers } });
}

/** Um erro que a tela mostra: a frase vai pra pessoa, nunca o erro interno. */
export function fail(message: string, status: number, extra: Record<string, unknown> = {}, headers?: HeadersInit): NextResponse {
  return json({ error: message, ...extra }, { status, headers });
}

/**
 * Falha inesperada: o erro de verdade fica no log do servidor, quem chamou
 * recebe só a frase. Mensagens de exceção podem trazer SQL, URL de provedor
 * ou token; elas não atravessam a rede.
 */
export function serverError(scope: string, error: unknown, message: string, status = 500): NextResponse {
  console.error(`[${scope}]`, error);
  return fail(message, status);
}

/** O corpo JSON validado pelo schema, ou null quando falta, não é JSON ou não confere. */
export async function readJson<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S> | null> {
  const parsed = schema.safeParse(await request.json().catch(() => null));
  return parsed.success ? parsed.data : null;
}
