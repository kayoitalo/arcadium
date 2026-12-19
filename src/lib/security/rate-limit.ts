import { prisma } from "@/lib/db/prisma";

/**
 * Um contador por janela fixa, no PostgreSQL: vale entre instâncias e não
 * zera num restart do serverless. Devolve false quando a janela estourou.
 */
export async function consumeLimit(key: string, windowMs: number, max: number, now = Date.now()): Promise<boolean> {
  const window = Math.floor(now / windowMs);
  const id = `${key}:${window}`;
  const counter = await prisma.authRateLimit.upsert({
    where: { key: id },
    create: { key: id, expiresAt: new Date((window + 1) * windowMs) },
    update: { attempts: { increment: 1 } },
  });
  return counter.attempts <= max;
}

/** As janelas vencidas saem num momento barato (a entrada de um visitante), não a cada leitura. */
export async function sweepLimits(now = Date.now()) {
  await prisma.authRateLimit.deleteMany({ where: { expiresAt: { lt: new Date(now) } } });
}
