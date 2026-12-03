import { authorizeApi } from "@/lib/security/api-auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/db/prisma";
import { LastFmProRequiredError } from "@/modules/listening/infrastructure/lastfm-adapter";
import { ListeningSyncService } from "@/modules/listening/application/sync-service";
import { activeHistorySource, historyProvider } from "@/modules/listening/application/history-source";
import { z } from "zod";

/** O usuário do Last.fm vem de quem chama; o do ListenBrainz vem da configuração, então o corpo pode vir sem ele. */
const syncRequestSchema = z.object({
  username: z.string().min(1, "Last.fm username is required").optional(),
});

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const userId = access.userId;
  const source = activeHistorySource();
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) return NextResponse.json({ provider: source.provider, connection: null, latestRun: null });
  const connection = await prisma.providerConnection.findUnique({
    where: { userId_provider: { userId: user.id, provider: source.provider } },
    select: { username: true, status: true, lastSyncedAt: true, syncRuns: { orderBy: { startedAt: "desc" }, take: 1 } },
  });
  if (!connection) return NextResponse.json({ provider: source.provider, connection: source.username ? { username: source.username, status: "ACTIVE", lastSyncedAt: null } : null, latestRun: null });
  const { syncRuns, ...details } = connection;
  return NextResponse.json({ provider: source.provider, connection: details, latestRun: syncRuns[0] ?? null });
}

export async function POST(request: Request) {
  const access = await authorizeApi(request, true);
  if (access.response) return access.response;
  const userId = access.userId;

  try {
    const body = await request.json().catch(() => ({}));
    const parsed = syncRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const source = activeHistorySource();
    // o cron continua mandando o usuário do Last.fm; com o ListenBrainz ativo, vale o da configuração
    const username = source.username ?? parsed.data.username;
    if (!username) {
      return NextResponse.json({ error: "Me diz o usuário do Last.fm." }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return NextResponse.json({ error: "Conta não encontrada." }, { status: 404 });

    await prisma.providerConnection.upsert({
      where: { userId_provider: { userId: user.id, provider: source.provider } },
      update: { username },
      create: { userId: user.id, provider: source.provider, username, status: "ACTIVE" },
    });

    const syncService = new ListeningSyncService(historyProvider(source.provider));
    const result = await syncService.runIncrementalSync(user.id, source.provider);

    return NextResponse.json({
      success: true,
      provider: source.provider,
      user: { id: user.id, username },
      sync: result,
    });
  } catch (error: any) {
    // o Last.fm cobrando Pro não é pane do app: 503 com o motivo, pro cron e pra tela dizerem o que é
    if (error instanceof LastFmProRequiredError) {
      console.warn("Sync API: Last.fm exige Pro do dono da chave");
      return NextResponse.json({ error: error.message, code: error.code }, { status: 503 });
    }
    console.error("Sync API error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to synchronize history" },
      { status: 500 }
    );
  }
}
