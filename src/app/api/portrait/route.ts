import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail } from "@/lib/http/api";
import { PortraitService } from "@/modules/conversation/application/portrait-service";
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  try { return json(await new PortraitService().load(access.userId)); }
  catch { return fail("Não consegui reunir teu retrato.", 503); }
}
