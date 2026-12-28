import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { consumeLimit } from "@/lib/security/rate-limit";
import { ItunesCatalogAdapter } from "@/modules/enrichment/infrastructure/itunes-catalog-adapter";
import type { AlbumEditionProvider } from "@/modules/recommendations/domain/album-journey";
import type { AlbumGenre } from "../domain/catalog";
import { cadernosValidos } from "../domain/guia";
import type { DayResult } from "../domain/progress";
import { spotifySearchAlbums } from "@/modules/spotify/application/spotify-player";
import { isSpotifyCatalogConfigured } from "@/modules/spotify/infrastructure/spotify-catalog-token";
import type { ClassicSpotifyPort } from "./classics-service";

/**
 * O Clássico dos amigos convidados: cada um numa conta própria, criada pelo
 * convite, com os cadernos que escolheu no guia de entrada e o "ouvi" marcado
 * à mão no lugar do histórico de escuta.
 */

/** Os cadernos que a pessoa topa; vazio é todos (o dono) ou ainda não escolheu (o amigo, antes do guia). */
export async function cadernosDe(userId: string): Promise<AlbumGenre[]> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { classicCadernos: true } });
  return cadernosValidos(user?.classicCadernos ?? []);
}

/**
 * Guarda os cadernos do guia. Se o caderno de amanhã que já estava pedido
 * saiu da lista, amanhã volta pra mistura, que sorteia só entre os escolhidos.
 */
export async function escolherCadernos(userId: string, values: readonly unknown[]): Promise<AlbumGenre[] | null> {
  const cadernos = cadernosValidos(values);
  if (!cadernos.length) return null;
  await prisma.$transaction([
    prisma.user.update({ where: { id: userId }, data: { classicCadernos: cadernos } }),
    prisma.classicDay.updateMany({ where: { userId, result: { equals: Prisma.DbNull }, nextGenre: { notIn: ["mistura", ...cadernos] } }, data: { nextGenre: "mistura" } }),
  ]);
  return cadernos;
}

/**
 * Quanto o dono sabe do Clássico de cada amigo: só o placar, por convite.
 * Nada do que ele escreveu. `dias`: discos com alguma faixa ouvida;
 * `inteiros`: discos ouvidos do começo ao fim, contando o de hoje.
 */
export interface PlacarDoAmigo { dias: number; inteiros: number; ultimo: string | null; cadernos: number }

export async function classicoDosAmigos(ownerId: string): Promise<Record<string, PlacarDoAmigo>> {
  const invites = await prisma.visitorInvite.findMany({ where: { userId: ownerId, guestUserId: { not: null } }, select: { id: true, guestUserId: true, guest: { select: { classicCadernos: true } } }, take: 50 });
  const guests = invites.map((invite) => invite.guestUserId!);
  if (!guests.length) return {};
  const [days, marcas] = await Promise.all([
    prisma.classicDay.findMany({ where: { userId: { in: guests } }, select: { userId: true, dayKey: true, albumKey: true, result: true, edition: true } }),
    // o dia de hoje ainda não fechou a conta: o que ele já ouviu está nas marcas
    prisma.classicMarca.findMany({ where: { userId: { in: guests } }, select: { userId: true, albumKey: true, faixa: true }, distinct: ["userId", "albumKey", "faixa"] }),
  ]);
  return Object.fromEntries(invites.map((invite) => {
    const dele = days.filter((day) => day.userId === invite.guestUserId);
    const faixas = new Map<string, number>();
    for (const marca of marcas) if (marca.userId === invite.guestUserId) faixas.set(marca.albumKey, (faixas.get(marca.albumKey) ?? 0) + 1);
    const comecados = new Set<string>(faixas.keys()), inteiros = new Set<string>();
    for (const day of dele) {
      const result = day.result && typeof day.result === "object" ? (day.result as unknown as DayResult) : null;
      const total = result?.total ?? (day.edition as { tracks?: unknown[] } | null)?.tracks?.length ?? 0;
      if ((result?.heard ?? 0) > 0) comecados.add(day.albumKey);
      // as marcas somam o dia do disco e as voltas: quem terminou no dia seguinte também ouviu inteiro
      if (result?.complete || (total > 0 && (faixas.get(day.albumKey) ?? 0) >= total)) inteiros.add(day.albumKey);
    }
    return [invite.id, {
      dias: comecados.size,
      inteiros: inteiros.size,
      ultimo: dele.map((day) => day.dayKey).sort().at(-1) ?? null,
      cadernos: invite.guest?.classicCadernos.length ?? 0,
    }];
  }));
}

/** Buscas ao catálogo da Apple que o Clássico de um amigo pode fazer por hora, quando a edição do disco ainda não está guardada. */
const FRIEND_CATALOG_PER_HOUR = 8;
const HOUR = 60 * 60 * 1000;

/**
 * O catálogo da Apple pro amigo: a edição vem guardada quando o disco já
 * saiu noutra jornada, o que é raro pra quem escolheu poucos cadernos; quando
 * não vem, a busca é de graça e sem chave, mas tem um teto por convite pra
 * ninguém gastar a cota de chamadas do servidor.
 */
export function catalogoDoAmigo(inviteId: string, catalog = new ItunesCatalogAdapter()): AlbumEditionProvider & Pick<ItunesCatalogAdapter, "artistEditions"> {
  const pode = () => consumeLimit(`friend-catalog:${inviteId}`, HOUR, FRIEND_CATALOG_PER_HOUR);
  return {
    searchEditions: async (artist, album, options) => (await pode() ? catalog.searchEditions(artist, album, options) : []),
    artistEditions: async (artist, album) => (await pode() ? catalog.artistEditions(artist, album) : []),
    lookupEdition: (id, options) => catalog.lookupEdition(id, options),
  };
}

/** Buscas de disco no Spotify que o Clássico de um amigo pode fazer por hora: uma por disco basta, e o achado fica guardado. */
const FRIEND_SPOTIFY_PER_HOUR = 6;

/**
 * O Spotify pro amigo: só achar o disco do dia no catálogo, com a chave do
 * app e um teto por convite, pra ele ter onde apertar o play. Nada da conta
 * dele nem da do dono. Passou do teto, a busca falha e tenta noutra visita;
 * até lá a folha mostra o link de busca.
 */
export function spotifyDoAmigo(inviteId: string, procurar = spotifySearchAlbums): ClassicSpotifyPort {
  return {
    catalogo: isSpotifyCatalogConfigured,
    conta: async () => null,
    procurar: async (title, artist) => {
      if (!await consumeLimit(`friend-spotify:${inviteId}`, HOUR, FRIEND_SPOTIFY_PER_HOUR)) throw new Error("O teto de buscas do convite acabou por agora");
      return procurar(title, artist);
    },
    recentes: async () => null,
    agora: async () => null,
    guardado: async () => null,
  };
}
