import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { currentSession } from "./session";
import { verifyCronAuth } from "./cron-auth";
import { isTrustedMutation } from "./request-origin";
import { visitorMayCall } from "./visitor-policy";
import { consumeLimit } from "./rate-limit";
import { isPreview } from "@/lib/runtime/deployment-policy.mjs";

/** Quantas chamadas uma visita faz por janela: folga pra navegar, pouca pra raspar. */
export const VISITOR_WINDOW_MS = 10 * 60 * 1000;
export const VISITOR_CALLS = 400;
export const VISITOR_LOOKUPS = 40;

/** `visitor`: quem chama entrou por convite e só lê os dados do dono; a rota esconde dele o que é ao vivo. */
type Access = { userId: string; visitor: boolean; response?: never } | { userId?: never; visitor?: never; response: NextResponse };

/** Called in each route, before payload parsing, database access or provider calls. */
export async function authorizeApi(request: Request, allowCron = false): Promise<Access> {
  try {
    if (allowCron && request.method === "POST" && verifyCronAuth(request).authorized) {
      if (isPreview()) {
        return { response: NextResponse.json({ error: "Agendamentos desativados na preview." }, { status: 403 }) };
      }
      const id = process.env.AUTH_USER_ID;
      const user = id ? await prisma.user.findUnique({ where: { id }, select: { id: true } }) : null;
      if (user) return { userId: user.id, visitor: false };
      return { response: NextResponse.json({ error: "Conta do agendamento não configurada." }, { status: 503 }) };
    }
    const session = await currentSession();
    if (!session) return { response: NextResponse.json({ error: "Entre para acessar sua conta." }, { status: 401 }) };
    if (!["GET", "HEAD", "OPTIONS"].includes(request.method) && !isTrustedMutation(request)) {
      return { response: NextResponse.json({ error: "Origem não autorizada." }, { status: 403 }) };
    }
    if (session.role === "visitor") {
      if (!visitorMayCall(request.method, new URL(request.url).pathname)) {
        return { response: NextResponse.json({ error: "Na visita isso fica só com o dono." }, { status: 403 }) };
      }
      const visit = session.tokenHash.slice(0, 32);
      // a busca de foto vai ao Spotify com as credenciais do app: tem um teto próprio, bem menor
      const lookup = request.method === "POST" && !await consumeLimit(`visit-lookup:${visit}`, VISITOR_WINDOW_MS, VISITOR_LOOKUPS);
      if (lookup || !await consumeLimit(`visit:${visit}`, VISITOR_WINDOW_MS, VISITOR_CALLS)) {
        return { response: NextResponse.json({ error: "Muita coisa de uma vez. Espera uns minutos." }, { status: 429, headers: { "Retry-After": "600" } }) };
      }
      return { userId: session.userId, visitor: true };
    }
    return { userId: session.userId, visitor: false };
  } catch {
    return { response: NextResponse.json({ error: "Não foi possível verificar o acesso." }, { status: 503 }) };
  }
}
