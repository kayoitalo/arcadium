import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail, serverError } from "@/lib/http/api";
import { ClassicsService } from "@/modules/classics/application/classics-service";
import { isDayKey, isMonthKey } from "@/modules/classics/domain/calendar";
import { CLASSIC_GENRES } from "@/modules/classics/domain/catalog";
import { REVIEW_MAX_CHARS } from "@/modules/classics/domain/review";
import { FAVORITA_NOTA_MAX } from "@/modules/classics/domain/favoritas";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("GENRE"), genre: z.enum(CLASSIC_GENRES) }).strict(),
  z.object({ action: z.literal("SHUFFLE") }).strict(),
  z.object({ action: z.literal("SEGUNDA") }).strict(),
  z.object({ action: z.literal("FAVORITA"), albumKey: z.string().min(1).max(80), faixa: z.number().int().min(0).max(200), marcada: z.boolean(), nota: z.string().max(FAVORITA_NOTA_MAX * 2).nullish() }).strict(),
  z.object({ action: z.literal("REVIEW"), albumKey: z.string().min(1).max(80), rating: z.number().int().min(1).max(5), comment: z.string().max(REVIEW_MAX_CHARS).nullish() }).strict(),
]);

/**
 * O jornal do dia: o disco, o progresso pelo histórico, o mês, as coleções e as edições anteriores.
 * Com `?mes=AAAA-MM`, outro mês do calendário; com `?dia=AAAA-MM-DD`, as edições daquele dia, pra ler de novo;
 * com `?estante`, a estante do leitor e a fila dos próximos discos.
 */
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const params = new URL(request.url).searchParams, mes = params.get("mes"), dia = params.get("dia");
  if ((mes !== null && !isMonthKey(mes)) || (dia !== null && !isDayKey(dia))) return fail("Data fora do calendário.", 400);
  try {
    // na visita a folha sai sem o Spotify do dono e sem o que toca agora
    const service = access.visitor ? new ClassicsService(undefined, undefined, false) : new ClassicsService();
    if (mes) return json({ month: await service.month(access.userId, mes) });
    if (params.has("estante")) return json({ estante: await service.estante(access.userId) });
    if (dia) {
      // a sala, reouvindo um disco antigo, precisa saber se o Spotify toca daqui
      const [edicoes, spotify] = await Promise.all([service.day(access.userId, dia), params.has("sala") ? service.contaSpotify(access.userId) : null]);
      return json({ edicoes, spotify });
    }
    return json(await service.view(access.userId));
  } catch (error) {
    return serverError("classics", error, "O jornal não saiu agora. Tenta de novo em instantes.");
  }
}

/** Escolher o caderno de amanhã, sortear outro disco pra hoje (antes de começar), puxar o disco de amanhã pra hoje (a 2ª edição, depois que o do dia fechou), dar nota a um disco ou marcar uma faixa favorita. */
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Escolha um caderno.", 400);
  try {
    const service = new ClassicsService();
    // a favorita é leve: devolve só as marcas do disco, sem refazer a folha
    if (parsed.data.action === "FAVORITA") {
      const favoritas = await service.favorita(access.userId, parsed.data.albumKey, parsed.data.faixa, parsed.data.marcada, parsed.data.nota);
      return favoritas ? json({ favoritas }) : fail("Essa faixa não está num disco do teu jornal.", 400);
    }
    if (parsed.data.action === "GENRE") await service.chooseGenre(access.userId, parsed.data.genre);
    else if (parsed.data.action === "SHUFFLE") await service.shuffle(access.userId);
    else if (parsed.data.action === "SEGUNDA") await service.segundaEdicao(access.userId);
    else if (!await service.review(access.userId, parsed.data.albumKey, parsed.data.rating, parsed.data.comment)) return fail("Esse disco ainda não saiu no teu jornal.", 400);
    return json(await service.view(access.userId));
  } catch (error) {
    return serverError("classics", error, "Não deu pra salvar agora.");
  }
}
