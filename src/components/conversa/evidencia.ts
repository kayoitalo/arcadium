/*
 * O que cada prova da conversa oferece: o som que toca, os nomes que a fala
 * grifa, a capa do índice e o rótulo da aba. Puro, sem DOM.
 */
import type { Claim } from "@/components/amigo/fala";
import type { SoundStep } from "@/components/amigo/use-sound";
import { cleanTitle } from "@/lib/music/track-title";
import type { Evidence } from "@/modules/conversation/domain/conversation.types";
import { decadeLabel } from "./provas";

export function stepsOf(evidence: Evidence | null | undefined): SoundStep[] {
  if (!evidence) return [];
  if (evidence.kind === "transition") {
    return [
      // a primeira toca um pouco e corta seco para a segunda: o "de repente"
      ...(evidence.from.previewUrl ? [{ url: evidence.from.previewUrl, seconds: 6.5 }] : []),
      ...(evidence.to.previewUrl ? [{ url: evidence.to.previewUrl }] : []),
    ];
  }
  if (evidence.kind === "decades") return [];
  return evidence.previewUrl ? [{ url: evidence.previewUrl }] : [];
}

/** O que a prova sustenta, como a frase nomearia: se a manchete citar, o grifo vai ali. */
export function marksOf(evidence: Evidence | null | undefined): string[] | undefined {
  if (!evidence) return undefined;
  if (evidence.kind === "transition") {
    // o "de repente" é a chegada: a segunda vem antes
    return [evidence.to.track, evidence.from.track, evidence.to.artist, evidence.from.artist];
  }
  if (evidence.kind === "ranking") {
    const row = evidence.rows[evidence.focusIndex];
    return [row.label, row.sub].filter(Boolean);
  }
  if (evidence.kind === "loop") return [evidence.track, evidence.artist];
  if (evidence.kind === "volta") return [evidence.album, evidence.artist];
  if (evidence.kind === "night") return evidence.steps.flatMap((step) => [step.track, step.artist]);
  if (evidence.kind !== "decades") return [evidence.artist];
  return evidence.focus.flatMap((decade) => [decadeLabel(decade), `${decade}s`]);
}

/** Os trechos da fala que apontam pra uma peça da prova: o nome na frase e a peça na tela. */
export function claimsOf(evidence: Evidence | null | undefined): Array<Claim & { target: string }> {
  if (!evidence) return [];
  if (evidence.kind === "transition") {
    return [
      { id: "to:track", text: cleanTitle(evidence.to.track), target: "to" },
      { id: "to:artist", text: evidence.to.artist, target: "to" },
      { id: "from:track", text: cleanTitle(evidence.from.track), target: "from" },
      { id: "from:artist", text: evidence.from.artist, target: "from" },
    ];
  }
  if (evidence.kind === "ranking") {
    const row = evidence.rows[evidence.focusIndex];
    return [
      { id: "row:label", text: cleanTitle(row.label), target: "bar" },
      ...(row.sub ? [{ id: "row:sub", text: row.sub, target: "bar" }] : []),
    ];
  }
  if (evidence.kind === "decades") {
    return evidence.focus.flatMap((decade) => [
      { id: `decada:${decade}`, text: decadeLabel(decade), target: `bar:${decade}` },
      { id: `decada-s:${decade}`, text: `${decade}s`, target: `bar:${decade}` },
    ]);
  }
  // nas outras provas, a faixa citada aponta pra linha dela, quando a prova tem lista; o resto, pra capa
  const rows: Array<[string, string]> =
    evidence.kind === "night" ? evidence.steps.map((step, order) => [step.track, `linha:${order}`])
    : evidence.kind === "binge" ? evidence.tracks.map((row, order) => [row.track, `linha:${order}`])
    : evidence.kind === "volta" ? evidence.tracks.map((row, order) => [row.track, `linha:${order}`])
    : evidence.kind === "outlier" ? [[evidence.genre, "fora"]]
    : [];
  const names =
    evidence.kind === "loop" ? [evidence.track, evidence.artist]
    : evidence.kind === "night" ? evidence.steps.map((step) => step.artist)
    : evidence.kind === "debut" ? [evidence.artist, evidence.firstTrack]
    : evidence.kind === "volta" ? [evidence.album, evidence.artist]
    : [evidence.artist];
  const seen = new Set<string>();
  return [...rows, ...names.map((name): [string, string] => [name, "cover"])]
    .map(([name, target]) => [cleanTitle(name), target] as const)
    .filter(([text]) => text && !seen.has(text.toLocaleLowerCase("pt-BR")) && seen.add(text.toLocaleLowerCase("pt-BR")))
    .map(([text, target], order) => ({ id: `nome:${order}`, text, target }));
}

/** O que a prévia está tocando, como a aba mostra: a faixa e de quem é. */
export function previewLabel(evidence: Evidence | null | undefined): string | null {
  if (!evidence || evidence.kind === "transition" || evidence.kind === "decades") return null;
  if (evidence.kind === "night") {
    // a prévia toca a faixa citada; leituras antigas não guardam qual, e aí era a que abriu a noite
    if (evidence.previewTrack) return `${evidence.previewTrack} · ${evidence.previewArtist ?? evidence.cover.artist}`;
    return evidence.steps[0] ? `${evidence.steps[0].track} · ${evidence.steps[0].artist}` : null;
  }
  if (evidence.kind === "ranking") return evidence.previewTrack;
  const track = evidence.kind === "loop" ? evidence.track : evidence.previewTrack;
  return track ? `${track} · ${evidence.artist}` : evidence.artist;
}

/** A capa que representa o assunto no índice: a de chegada numa transição; décadas não têm capa. */
export function coverOf(evidence: Evidence | null | undefined): string | null {
  if (!evidence) return null;
  if (evidence.kind === "transition") return evidence.to.cover.url ?? evidence.from.cover.url;
  if (evidence.kind === "decades") return null;
  return "cover" in evidence ? evidence.cover.url : null;
}
