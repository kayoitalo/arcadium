import { authorizeApi } from "@/lib/security/api-auth";
import { PRIVATE_HEADERS, json, fail, serverError } from "@/lib/http/api";
import { privateDownloadFailure } from "@/lib/http/private-download";
import { exportPersonalData, purgeListeningHistory } from "@/modules/listening/application/personal-data";

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  // é um download do navegador: sessão vencida volta pro login, não vira um arquivo de erro
  if (access.response) return privateDownloadFailure(request, access.response, true);
  try {
    const data = await exportPersonalData(access.userId);
    if (!data) return fail("Conta não encontrada.", 404);
    return new Response(JSON.stringify(data, null, 2), {
      headers: {
        ...PRIVATE_HEADERS,
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="arcadium_export_${data.exportedAt.slice(0, 10)}.json"`,
      },
    });
  } catch (error) {
    return serverError("user.data", error, "Não consegui exportar teus dados.");
  }
}

export async function DELETE(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  try {
    const deleted = await purgeListeningHistory(access.userId);
    if (deleted === null) return fail("Há uma sincronização em andamento. Aguarde terminar antes de apagar o histórico.", 409);
    return json({ success: true, message: `${deleted} audições apagadas; as conexões foram zeradas.` });
  } catch (error) {
    return serverError("user.data", error, "Não consegui apagar o histórico.");
  }
}
