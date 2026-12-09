import { z } from "zod";
import type { ClassicAlbum } from "./catalog";
import type { ClassicTrack } from "./progress";

/**
 * A matéria do dia, escrita pelo Gemini uma vez por disco do dia. O app dá
 * o disco, a ordem e as faixas; o modelo só escreve sobre o que é fato
 * conhecido. As faixas citadas vêm por número e são conferidas aqui.
 */
/** Passou do tamanho: corta na última palavra inteira, em vez de jogar a matéria toda fora. */
export function clip(value: string, max: number): string {
  if (value.length <= max) return value;
  const cut = value.slice(0, max - 1), space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.–—-]+$/, "")}…`;
}
const text = (max: number) => z.string().trim().min(1).transform((value) => clip(value, max));
const faixa = z.coerce.number().int().min(1);
/** Corta a lista antes de validar: uma linha a mais, e ruim, não derruba as que ficam. */
const upTo = <T extends z.ZodTypeAny>(max: number, row: T) => z.preprocess((value) => (Array.isArray(value) ? value.slice(0, max) : value), z.array(row));
export const storySchema = z.object({
  abre: text(420),
  secoes: upTo(3, z.object({ titulo: text(40), texto: text(420) })).pipe(z.array(z.any()).min(1)),
  tres: upTo(3, z.object({ faixa, por: text(120) })).default([]),
  notas: upTo(40, z.object({ faixa, nota: text(170) })).default([]),
  /** Só as matérias escritas à mão trazem: o Gemini não escreve curiosidades. */
  curiosidades: z.array(z.string()).optional(),
});
export type ClassicStory = z.infer<typeof storySchema>;

export function readStory(value: unknown, trackCount: number): ClassicStory | null {
  const parsed = storySchema.safeParse(value);
  if (!parsed.success) return null;
  const inside = (faixa: number) => faixa <= trackCount;
  const story = parsed.data;
  return { ...story, tres: story.tres.filter((row) => inside(row.faixa)), notas: story.notas.filter((row) => inside(row.faixa)) };
}

export function storyPrompt(album: ClassicAlbum, tracks: ClassicTrack[]): string {
  const list = tracks.map((track, index) => `${index + 1}. ${track.name}`).join("\n");
  return [
    `Tu escreve a matéria de capa de um jornalzinho de um app de música. O disco do dia é "${album.title}", de ${album.artist} (${album.year}).`,
    "A pessoa vai ouvir o disco inteiro, na ordem. Escreve como um amigo que entende de música e fala com ela de \"tu\", em português do Brasil, frases curtas, sem exagero e sem adjetivo vazio.",
    "Use só fatos amplamente documentados sobre o disco: quem fez, como foi gravado, o que mudou, como foi recebido. Na dúvida sobre um fato, deixa de fora. Não invente números, datas nem citações.",
    "Faixas, na ordem da edição:",
    list,
    "Devolve só JSON neste formato:",
    '{"abre": "parágrafo de abertura, até 400 caracteres", "secoes": [{"titulo": "Quem fez", "texto": "..."}, {"titulo": "O que mudou", "texto": "..."}, {"titulo": "O que dizem", "texto": "..."}], "tres": [{"faixa": 4, "por": "o motivo de não perder, até 110 caracteres, começando com \\"pelo\\" ou \\"pela\\""}], "notas": [{"faixa": 1, "nota": "uma coisa pra reparar nessa faixa, até 160 caracteres"}]}',
    "Em \"tres\", as três faixas que não dá pra perder. Em \"notas\", uma nota por faixa, todas as faixas, pelo número da lista.",
  ].join("\n");
}
