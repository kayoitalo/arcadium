import { authorizeApi } from "@/lib/security/api-auth";
import { readingNow } from "@/lib/security/visitor-policy";
import { json, fail } from "@/lib/http/api";
import { PortraitService } from "@/modules/conversation/application/portrait-service";
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  try { return json(await new PortraitService().load(access.userId, readingNow(access.visitor))); }
  catch { return fail("Não consegui reunir teu retrato.", 503); }
}
