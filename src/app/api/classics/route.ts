import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { json, fail, serverError } from "@/lib/http/api";
import { ClassicsService, SemEdicao } from "@/modules/classics/application/classics-service";
import { isDayKey, isMonthKey } from "@/modules/classics/domain/calendar";
import { CLASSIC_GENRES } from "@/modules/classics/domain/catalog";
import { CONTEXTO_MAX_CHARS, FAMILIARIDADES, REVIEW_MAX_CHARS } from "@/modules/classics/domain/review";
import { FAVORITA_NOTA_MAX } from "@/modules/classics/domain/favoritas";
import { guia, PORTA } from "@/modules/classics/domain/guia";
import { cadernosDe, catalogoDoAmigo, escolherCadernos, spotifyDoAmigo } from "@/modules/classics/application/amigos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("GENRE"), genre: z.enum(CLASSIC_GENRES) }).strict(),
  z.object({ action: z.literal("SHUFFLE") }).strict(),
  z.object({ action: z.literal("SEGUNDA") }).strict(),
  z.object({ action: z.literal("FAVORITA"), albumKey: z.string().min(1).max(80), faixa: z.number().int().min(0).max(200), marcada: z.boolean(), nota: z.string().max(FAVORITA_NOTA_MAX * 2).nullish() }).strict(),
  // "ouvi distraído": devolve o disco pra fila, ou desfaz
  z.object({ action: z.literal("DEVOLVER"), albumKey: z.string().min(1).max(80), devolvido: z.boolean() }).strict(),
  // a crítica, com ou sem estrela; `volta` guarda a anterior em vez de reescrever
  z.object({ action: z.literal("REVIEW"), albumKey: z.string().min(1).max(80), rating: z.number().int().min(1).max(5).nullish(), comment: z.string().max(REVIEW_MAX_CHARS).nullish(),
    familiaridade: z.enum(FAMILIARIDADES).nullish(), contexto: z.string().max(CONTEXTO_MAX_CHARS).nullish(), volta: z.boolean().optional() }).strict(),
  // só do amigo: o "ouvi" marcado à mão (com `albumKey`, também o "reouvi" num disco que já passou) e os cadernos do guia de entrada
  z.object({ action: z.literal("OUVI"), faixas: z.array(z.number().int().min(0).max(200)).min(1).max(60), marcada: z.boolean(), albumKey: z.string().min(1).max(80).optional() }).strict(),
  z.object({ action: z.literal("CADERNOS"), cadernos: z.array(z.enum(CLASSIC_GENRES)).min(1).max(CLASSIC_GENRES.length) }).strict(),
]);

type Autorizado = { userId: string; visitor: boolean; role: string; inviteId: string | null };

/** A folha de quem chama: a visita sem o ao vivo do dono; o amigo na conta dele, com o "ouvi" no lugar do histórico e o catálogo e a busca no Spotify com teto. */
function servicoDe(access: Autorizado) {
  if (access.role === "friend") return new ClassicsService(catalogoDoAmigo(access.inviteId!), spotifyDoAmigo(access.inviteId!), false, true);
  return access.visitor ? new ClassicsService(undefined, undefined, false) : new ClassicsService();
}

/** O amigo que ainda não passou pelo guia não tem jornal: o primeiro disco depende dos cadernos que ele escolher. */
async function semCadernos(access: Autorizado) {
  return access.role === "friend" && !(await cadernosDe(access.userId)).length;
}
const guiaPrimeiro = () => fail("Escolhe os cadernos no guia antes do primeiro disco.", 409, { guia: true });

/**
 * O jornal do dia: o disco, o progresso pelo histórico, o mês, as coleções e as edições anteriores.
 * Com `?mes=AAAA-MM`, outro mês do calendário; com `?dia=AAAA-MM-DD`, as edições daquele dia, pra ler de novo;
 * com `?chamada`, só o disco e a manchete, sem esperar provedor; com `?estante`, a estante do leitor, com o disco de amanhã lacrado.
 */
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const params = new URL(request.url).searchParams, mes = params.get("mes"), dia = params.get("dia");
  if ((mes !== null && !isMonthKey(mes)) || (dia !== null && !isDayKey(dia))) return fail("Data fora do calendário.", 400);
  try {
    // o guia de entrada: os cadernos, a ordem sugerida e o que a pessoa já escolheu
    if (params.has("guia")) return json({ guia: guia(), porta: PORTA, cadernos: await cadernosDe(access.userId) });
    if (await semCadernos(access)) return guiaPrimeiro();
    // na visita a folha sai sem o Spotify do dono e sem o que toca agora
    const service = servicoDe(access);
    if (mes) return json({ month: await service.month(access.userId, mes) });
    if (params.has("chamada")) return json({ chamada: await service.chamada(access.userId) });
    if (params.has("estante")) return json({ estante: await service.estante(access.userId) });
    if (dia) {
      // a sala, reouvindo um disco antigo, precisa saber se o Spotify toca daqui
      const [edicoes, spotify] = await Promise.all([service.day(access.userId, dia), params.has("sala") ? service.contaSpotify(access.userId) : null]);
      return json({ edicoes, spotify });
    }
    return json(await service.view(access.userId));
  } catch (error) {
    if (error instanceof SemEdicao) return fail("O Clássico daqui ainda não teve a primeira edição.", 404);
    return serverError("classics", error, "O jornal não saiu agora. Tenta de novo em instantes.");
  }
}

/** Escolher o caderno de amanhã, sortear outro disco pra hoje (uma vez, antes de começar), puxar o disco de amanhã pra hoje (a 2ª edição, depois que o do dia fechou), devolver um disco ouvido distraído, dar nota a um disco ou marcar uma faixa favorita. */
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail("Escolha um caderno.", 400);
  const friend = access.role === "friend";
  // o "ouvi" e o guia são do amigo: o dono tem o histórico de escuta, e os cadernos dele são todos
  if ((parsed.data.action === "OUVI" || parsed.data.action === "CADERNOS") && !friend) return fail("Isso é do Clássico dos amigos.", 403);
  try {
    if (parsed.data.action === "CADERNOS") {
      const cadernos = await escolherCadernos(access.userId, parsed.data.cadernos);
      return cadernos ? json({ cadernos }) : fail("Escolhe pelo menos um caderno.", 400);
    }
    if (await semCadernos(access)) return guiaPrimeiro();
    const service = servicoDe(access);
    if (parsed.data.action === "OUVI") {
      if (!await service.marcar(access.userId, parsed.data.faixas, parsed.data.marcada, new Date(), parsed.data.albumKey)) return fail("Essas faixas não estão num disco do teu jornal.", 400);
      return json(await service.view(access.userId));
    }
    // a favorita é leve: devolve só as marcas do disco, sem refazer a folha
    if (parsed.data.action === "FAVORITA") {
      const favoritas = await service.favorita(access.userId, parsed.data.albumKey, parsed.data.faixa, parsed.data.marcada, parsed.data.nota);
      return favoritas ? json({ favoritas }) : fail("Essa faixa não está num disco do teu jornal.", 400);
    }
    if (parsed.data.action === "DEVOLVER") { if (!await service.devolver(access.userId, parsed.data.albumKey, parsed.data.devolvido)) return fail("Esse disco não dá pra devolver.", 400); }
    else if (parsed.data.action === "GENRE") { if (!await service.chooseGenre(access.userId, parsed.data.genre)) return fail("Esse caderno ficou de fora dos teus.", 400); }
    else if (parsed.data.action === "SHUFFLE") await service.shuffle(access.userId);
    else if (parsed.data.action === "SEGUNDA") await service.segundaEdicao(access.userId);
    else {
      const { action: _, albumKey, volta, ...critica } = parsed.data;
      if (!await service.review(access.userId, albumKey, critica, volta)) return fail("Escreve alguma coisa sobre um disco que já saiu no teu jornal.", 400);
    }
    return json(await service.view(access.userId));
  } catch (error) {
    return serverError("classics", error, "Não deu pra salvar agora.");
  }
}
