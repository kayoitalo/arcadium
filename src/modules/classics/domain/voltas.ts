import { trackIndex, type ClassicTrack, type Listen } from "./progress";

/**
 * As voltas: um disco do Clássico ouvido de novo depois do dia dele. Faixa
 * avulsa ou o disco inteiro, conta como coisa boa: o disco ficou. Não entra na
 * sequência de dias, que é do disco do dia; é um prêmio à parte.
 */

/** Uma tocada de volta: a faixa (índice na edição) e quando (segundos UTC). */
export interface Volta { i: number; at: number }

/** Um disco que já passou, pronto pra ser reconhecido: as faixas, os artistas e de quando em diante uma tocada é volta. */
export interface DiscoPassado { albumKey: string; tracks: ClassicTrack[]; artists: string[]; depoisDe: number }

/** Quantas tocadas de volta um disco guarda: as mais antigas saem primeiro. */
export const MAX_VOLTAS = 2000;

/** As tocadas que são voltas a algum disco passado, separadas por disco. */
export function acharVoltas(discos: DiscoPassado[], listens: Listen[]): Map<string, Volta[]> {
  const achadas = new Map<string, Volta[]>();
  for (const listen of listens) {
    for (const disco of discos) {
      if (listen.at < disco.depoisDe) continue;
      const i = trackIndex(disco.tracks, disco.artists, listen);
      if (i < 0) continue;
      achadas.set(disco.albumKey, [...(achadas.get(disco.albumKey) ?? []), { i, at: listen.at }]);
      break;
    }
  }
  return achadas;
}

/** As voltas guardadas mais as novas, sem repetir a mesma tocada (mesma faixa, menos de um minuto de diferença). */
export function juntarVoltas(antes: Volta[], novas: Volta[]): Volta[] {
  const todas = [...antes];
  for (const nova of novas) if (!todas.some((o) => o.i === nova.i && Math.abs(o.at - nova.at) < 60)) todas.push(nova);
  return todas.sort((x, y) => x.at - y.at).slice(-MAX_VOLTAS);
}

/** Lê o JSON guardado, descartando o que não é uma tocada. */
export const lerVoltas = (raw: unknown): Volta[] =>
  Array.isArray(raw) ? raw.filter((v): v is Volta => !!v && typeof v === "object" && Number.isInteger((v as Volta).i) && typeof (v as Volta).at === "number") : [];

/** O resumo de um disco: em quantos dias voltou, quantas vezes inteiro (todas as faixas num mesmo dia), quantas faixas e quando foi a última. */
export interface ResumoVoltas { dias: number; inteiras: number; faixas: number; ultima: string; }

/** `diaDe` dá a chave AAAA-MM-DD de uma hora, no fuso da conta. */
export function resumoVoltas(voltas: Volta[], total: number, diaDe: (at: number) => string): ResumoVoltas | null {
  if (!voltas.length) return null;
  const porDia = new Map<string, Set<number>>();
  for (const v of voltas) { const d = diaDe(v.at); porDia.set(d, (porDia.get(d) ?? new Set()).add(v.i)); }
  const dias = [...porDia.keys()].sort();
  return {
    dias: dias.length,
    inteiras: total > 0 ? [...porDia.values()].filter((faixas) => faixas.size >= total).length : 0,
    faixas: voltas.length,
    ultima: dias[dias.length - 1],
  };
}
