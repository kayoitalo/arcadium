import { authorizeApi } from "@/lib/security/api-auth";
import { json } from "@/lib/http/api";
import { discoveryError } from "@/modules/recommendations/infrastructure/api-error";
import { TerritoryService } from "@/modules/recommendations/application/territory-service";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  try { return json(await new TerritoryService().doors(access.userId)); }
  catch (error) { return discoveryError(error); }
}
