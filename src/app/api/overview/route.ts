import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { readingNow } from "@/lib/security/visitor-policy";
import { json, fail, serverError } from "@/lib/http/api";
import { OverviewService } from "@/modules/statistics/application/overview-service";

export const dynamic = "force-dynamic";

const period = z.enum(["1d", "7d", "30d", "1y", "all"]).default("30d");

/** As métricas de um período e a mudança de gosto, em pontos de participação. */
export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const parsed = period.safeParse(new URL(request.url).searchParams.get("period") ?? undefined);
  if (!parsed.success) return fail("Período inválido.", 400);
  try {
    return json(await new OverviewService().getOverviewData(access.userId, parsed.data, readingNow(access.visitor)));
  } catch (error) {
    return serverError("overview", error, "Não consegui montar o período.");
  }
}
