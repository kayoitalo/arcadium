import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { WeeklyJourneyService } from "@/modules/recommendations/application/weekly-journey-service";
import { WeeklyNarrativeService } from "@/modules/recommendations/application/weekly-narrative-service";
import { weeklyEnabled } from "@/modules/recommendations/domain/weekly-journey";
import { discoveryError } from "@/modules/recommendations/infrastructure/api-error";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("PREPARE") }).strict(),
  z.object({ action: z.literal("START"), entryId: z.uuid() }).strict(),
  z.object({ action: z.literal("EXPOSE"), entryId: z.uuid() }).strict(),
  z.object({ action: z.literal("NARRATE"), journeyId: z.uuid() }).strict(),
]);

export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const params = new URL(request.url).searchParams;
  const query = z.object({ id: z.uuid().optional(), history: z.literal("1").optional(), before: z.uuid().optional() }).safeParse({
    id: params.get("id") ?? undefined, history: params.get("history") ?? undefined, before: params.get("before") ?? undefined,
  });
  if (!query.success) return fail("Jornada semanal inválida.", 400);
  try {
    const service = new WeeklyJourneyService();
    const { id, history, before } = query.data;
    if (id) return json({ current: await service.byId(access.userId, id), previous: null, canPrepare: false });
    if (history) return json(await service.history(access.userId, before));
    return json(await service.current(access.userId));
  } catch (error) { return discoveryError(error); }
}

export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Escolha uma ação da jornada semanal.", 400);
  const input = parsed.data;
  try {
    const service = new WeeklyJourneyService();
    if (input.action === "PREPARE") {
      if (!weeklyEnabled()) return fail("A jornada semanal está indisponível.", 404);
      return json(await service.prepare(access.userId));
    }
    if (input.action === "NARRATE") return json(await new WeeklyNarrativeService().prepare(access.userId, input.journeyId));
    if (input.action === "EXPOSE") return json(await service.expose(access.userId, input.entryId));
    return json(await service.start(access.userId, input.entryId));
  } catch (error) { return discoveryError(error); }
}
