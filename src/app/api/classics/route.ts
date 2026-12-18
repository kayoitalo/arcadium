import { NextResponse } from "next/server";
import { z } from "zod";
import { authorizeApi } from "@/lib/security/api-auth";
import { ClassicsService, isDayKey, isMonthKey } from "@/modules/classics/application/classics-service";
import { CLASSIC_GENRES } from "@/modules/classics/domain/catalog";
import { REVIEW_MAX_CHARS } from "@/modules/classics/domain/review";
import { FAVORITA_NOTA_MAX } from "@/modules/classics/domain/favoritas";
import { guia, PORTA } from "@/modules/classics/domain/guia";
import { cadernosDe, catalogoDoAmigo, escolherCadernos } from "@/modules/classics/application/amigos";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
const headers = { "Cache-Control": "private, no-store" };
const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("GENRE"), genre: z.enum(CLASSIC_GENRES) }).strict(),
  z.object({ action: z.literal("SHUFFLE") }).strict(),
  z.object({ action: z.literal("SEGUNDA") }).strict(),
  z.object({ action: z.literal("FAVORITA"), albumKey: z.string().min(1).max(80), faixa: z.number().int().min(0).max(200), marcada: z.boolean(), nota: z.string().max(FAVORITA_NOTA_MAX * 2).nullish() }).strict(),
  z.object({ action: z.literal("REVIEW"), albumKey: z.string().min(1).max(80), rating: z.number().int().min(1).max(5), comment: z.string().max(REVIEW_MAX_CHARS).nullish() }).strict(),
  // só do amigo: o "ouvi" marcado à mão e os cadernos do guia de entrada
  z.object({ action: z.literal("OUVI"), faixas: z.array(z.number().int().min(0).max(200)).min(1).max(60), marcada: z.boolean() }).strict(),
  z.object({ action: z.literal("CADERNOS"), cadernos: z.array(z.enum(CLASSIC_GENRES)).min(1).max(CLASSIC_GENRES.length) }).strict(),
]);

type Autorizado = { userId: string; visitor: boolean; role: string; inviteId: string | null };

/** A folha de quem chama: a visita sem o ao vivo do dono; o amigo na conta dele, com o "ouvi" no lugar do histórico e o catálogo com teto. */
function servicoDe(access: Autorizado) {
  if (access.role === "friend") return new ClassicsService(catalogoDoAmigo(access.inviteId!), undefined, false, true);
  return access.visitor ? new ClassicsService(undefined, undefined, false) : new ClassicsService();
}

/** O amigo que ainda não passou pelo guia não tem jornal: o primeiro disco depende dos cadernos que ele escolher. */
async function semCadernos(access: Autorizado) {
  return access.role === "friend" && !(await cadernosDe(access.userId)).length;
}
const guiaPrimeiro = () => NextResponse.json({ error: "Escolhe os cadernos no guia antes do primeiro disco.", guia: true }, { status: 409, headers });

/**
 * O jornal do dia: o disco, o progresso pelo histórico, o mês, as coleções e as edições anteriores.
 * Com `?mes=AAAA-MM`, outro mês do calendário; com `?dia=AAAA-MM-DD`, as edições daquele dia, pra ler de novo;
 * com `?estante`, a estante do leitor e a fila dos próximos discos.
 */
export async function GET(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const params = new URL(request.url).searchParams, mes = params.get("mes"), dia = params.get("dia");
  if ((mes !== null && !isMonthKey(mes)) || (dia !== null && !isDayKey(dia))) return NextResponse.json({ error: "Data fora do calendário." }, { status: 400, headers });
  try {
    // o guia de entrada: os cadernos, a ordem sugerida e o que a pessoa já escolheu
    if (params.has("guia")) return NextResponse.json({ guia: guia(), porta: PORTA, cadernos: await cadernosDe(access.userId) }, { headers });
    if (await semCadernos(access)) return guiaPrimeiro();
    // na visita a folha sai sem o Spotify do dono e sem o que toca agora
    const service = servicoDe(access);
    if (mes) return NextResponse.json({ month: await service.month(access.userId, mes) }, { headers });
    if (params.has("estante")) return NextResponse.json({ estante: await service.estante(access.userId) }, { headers });
    if (dia) {
      // a sala, reouvindo um disco antigo, precisa saber se o Spotify toca daqui
      const [edicoes, spotify] = await Promise.all([service.day(access.userId, dia), params.has("sala") ? service.contaSpotify(access.userId) : null]);
      return NextResponse.json({ edicoes, spotify }, { headers });
    }
    return NextResponse.json(await service.view(access.userId), { headers });
  } catch (error) {
    console.error("Classics API error:", error);
    return NextResponse.json({ error: "O jornal não saiu agora. Tenta de novo em instantes." }, { status: 500, headers });
  }
}

/** Escolher o caderno de amanhã, sortear outro disco pra hoje (antes de começar), puxar o disco de amanhã pra hoje (a 2ª edição, depois que o do dia fechou), dar nota a um disco ou marcar uma faixa favorita. */
export async function POST(request: Request) {
  const access = await authorizeApi(request); if (access.response) return access.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Escolha um caderno." }, { status: 400, headers });
  const friend = access.role === "friend";
  // o "ouvi" e o guia são do amigo: o dono tem o histórico de escuta, e os cadernos dele são todos
  if ((parsed.data.action === "OUVI" || parsed.data.action === "CADERNOS") && !friend) return NextResponse.json({ error: "Isso é do Clássico dos amigos." }, { status: 403, headers });
  try {
    if (parsed.data.action === "CADERNOS") {
      const cadernos = await escolherCadernos(access.userId, parsed.data.cadernos);
      return cadernos ? NextResponse.json({ cadernos }, { headers }) : NextResponse.json({ error: "Escolhe pelo menos um caderno." }, { status: 400, headers });
    }
    if (await semCadernos(access)) return guiaPrimeiro();
    const service = servicoDe(access);
    if (parsed.data.action === "OUVI") {
      if (!await service.marcar(access.userId, parsed.data.faixas, parsed.data.marcada)) return NextResponse.json({ error: "Essas faixas não estão no disco de hoje." }, { status: 400, headers });
      return NextResponse.json(await service.view(access.userId), { headers });
    }
    // a favorita é leve: devolve só as marcas do disco, sem refazer a folha
    if (parsed.data.action === "FAVORITA") {
      const favoritas = await service.favorita(access.userId, parsed.data.albumKey, parsed.data.faixa, parsed.data.marcada, parsed.data.nota);
      return favoritas ? NextResponse.json({ favoritas }, { headers }) : NextResponse.json({ error: "Essa faixa não está num disco do teu jornal." }, { status: 400, headers });
    }
    if (parsed.data.action === "GENRE") { if (!await service.chooseGenre(access.userId, parsed.data.genre)) return NextResponse.json({ error: "Esse caderno ficou de fora dos teus." }, { status: 400, headers }); }
    else if (parsed.data.action === "SHUFFLE") await service.shuffle(access.userId);
    else if (parsed.data.action === "SEGUNDA") await service.segundaEdicao(access.userId);
    else if (!await service.review(access.userId, parsed.data.albumKey, parsed.data.rating, parsed.data.comment)) return NextResponse.json({ error: "Esse disco ainda não saiu no teu jornal." }, { status: 400, headers });
    return NextResponse.json(await service.view(access.userId), { headers });
  } catch (error) {
    console.error("Classics API error:", error);
    return NextResponse.json({ error: "Não deu pra salvar agora." }, { status: 500, headers });
  }
}
