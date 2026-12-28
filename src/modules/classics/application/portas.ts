import { prisma } from "@/lib/db/prisma";
import { windowOf } from "../domain/calendar";
import { classicByKey } from "../domain/catalog";
import { edicaoOriginal } from "../domain/edicoes-originais";
import { portasAbertas, type Porta } from "../domain/portas";
import { edicaoDe } from "./escuta";

/** Uma porta como a tela recebe: `id` já leva o disco de onde ela sai. */
export interface PortaNaTela extends Omit<Porta, "id"> { id: string; naEstante: boolean; guardada: boolean }

/** O disco amado e o que ele abre. */
export interface PortasDoDisco {
  disco: { key: string; title: string; artist: string; coverUrl: string | null; dayKey: string; slot: number; nota: number | null; favoritas: string[]; faixas: string[] };
  portas: PortaNaTela[];
  /** Os outros discos amados com porta, na ordem em que a tela passa por eles. */
  outros: Array<{ key: string; title: string }>;
}

const idDe = (albumKey: string, porta: string) => `${albumKey}:${porta}`;

/** Os discos que já saíram pro leitor, com a última edição de cada um. */
async function saidas(userId: string, now: Date) {
  const rows = await prisma.classicDay.findMany({ where: { userId }, orderBy: [{ dayKey: "asc" }, { slot: "asc" }], select: { albumKey: true, dayKey: true, slot: true, timezone: true, edition: true } });
  return new Map(rows.filter((row) => windowOf(row.dayKey, row.timezone).start <= now).map((row) => [row.albumKey, row]));
}

/**
 * De um disco que o leitor amou (uma favorita, ou 4 e 5 estrelas) às portas
 * dele. Cada dia abre num disco; com `pedido`, naquele. Sem nenhum disco amado
 * com porta, nada.
 */
export async function portasDoDia(userId: string, pedido: string | null, now = new Date()): Promise<PortasDoDisco | null> {
  const [sairam, reviews, favoritas] = await Promise.all([
    saidas(userId, now),
    prisma.classicReview.findMany({ where: { userId }, select: { albumKey: true, rating: true } }),
    prisma.classicFavorita.findMany({ where: { userId }, orderBy: { faixa: "asc" }, select: { albumKey: true, nome: true } }),
  ]);
  const saiu = new Set(sairam.keys()), nota = new Map(reviews.map((row) => [row.albumKey, row.rating]));
  const amados = [...new Set([...favoritas.map((row) => row.albumKey), ...reviews.filter((row) => (row.rating ?? 0) >= 4).map((row) => row.albumKey)])]
    .filter((key) => saiu.has(key) && classicByKey(key))
    // os que saíram por último primeiro: é neles que a cabeça ainda está
    .sort((a, b) => sairam.get(b)!.dayKey.localeCompare(sairam.get(a)!.dayKey))
    .map((key) => ({ key, portas: portasAbertas(key, saiu) })).filter(({ portas }) => portas.length > 0);
  if (!amados.length) return null;
  const { key, portas } = amados.find((disco) => disco.key === pedido) ?? amados[Math.floor(now.getTime() / 86_400_000) % amados.length];
  const album = classicByKey(key)!, saida = sairam.get(key)!, edition = edicaoDe(saida.edition);
  const ids = portas.map((porta) => idDe(key, porta.id));
  const guardadas = new Set((await prisma.collectionEntry.findMany({ where: { userId, sourceItemId: { in: ids } }, select: { sourceItemId: true } })).map((row) => row.sourceItemId));
  const capa = (outro: string) => edicaoDe(sairam.get(outro)?.edition)?.artworkUrl ?? edicaoOriginal(outro)?.frente ?? null;
  return {
    disco: { key, title: album.title, artist: album.artist, coverUrl: edition?.artworkUrl ?? edicaoOriginal(key)?.frente ?? null, dayKey: saida.dayKey, slot: saida.slot, nota: nota.get(key) ?? null,
      favoritas: favoritas.filter((row) => row.albumKey === key).map((row) => row.nome), faixas: edition?.tracks.map((track) => track.name) ?? [] },
    portas: portas.map(({ naEstante, ...porta }, i) => ({ ...porta, id: ids[i], capa: naEstante ? capa(naEstante) ?? porta.capa : porta.capa, naEstante: Boolean(naEstante), guardada: guardadas.has(ids[i]) })),
    outros: amados.map((disco) => ({ key: disco.key, title: classicByKey(disco.key)!.title })),
  };
}

/** Uma porta pelo id, só se este leitor já pode abrir. */
export async function portaDoLeitor(userId: string, id: string, now = new Date()): Promise<Porta | null> {
  const corte = id.indexOf(":"), albumKey = id.slice(0, corte), saiu = new Set((await saidas(userId, now)).keys());
  return corte > 0 && saiu.has(albumKey) ? portasAbertas(albumKey, saiu).find((porta) => porta.id === id.slice(corte + 1)) ?? null : null;
}
