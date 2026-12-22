import { trackIndex, type ClassicTrack, type Listen } from "./progress";

/**
 * As voltas: um disco do Clássico ouvido de novo depois do dia dele. Faixa
 * avulsa ou o disco inteiro, conta como coisa boa: o disco ficou. Não entra na
 * conta da semana, a não ser que complete um disco que tinha ficado pela
 * metade: aí ele fecha no dia em que terminou.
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

/** A hora da tocada que completou o disco, juntando as faixas do dia dele com as voltas; null se ainda falta. */
function completouEm(ouvidas: readonly number[], voltas: Volta[], total: number): number | null {
  if (total <= 0) return null;
  const faixas = new Set(ouvidas.filter((i) => i >= 0 && i < total));
  for (const volta of [...voltas].sort((x, y) => x.at - y.at)) {
    if (volta.i >= 0 && volta.i < total) faixas.add(volta.i);
    if (faixas.size >= total) return volta.at;
  }
  return null;
}

/** Uma edição que já saiu, pra saber se e quando o disco dela fechou. */
export interface EdicaoSaida { id: string; albumKey: string; dayKey: string; ouvidas: readonly number[]; total: number; completo: boolean; devolvido: boolean }
/** Quando uma edição fechou: `depois` se foi em outro dia, pelas voltas; `conta` é falso quando o disco devolvido fecha pela segunda vez. */
export interface Fechamento { dia: string; depois: boolean; conta: boolean }

/**
 * As edições que fecharam, cada uma uma vez: no dia dela, ou no dia em que as
 * voltas completaram o que faltava. As voltas de uma edição vão até o disco
 * sair de novo. `edicoes` da mais antiga pra mais nova.
 */
export function fechamentos(edicoes: EdicaoSaida[], voltas: Map<string, Volta[]>, diaDe: (at: number) => string): Map<string, Fechamento> {
  const fecharam = new Map<string, Fechamento>();
  const porDisco = new Map<string, EdicaoSaida[]>();
  for (const edicao of edicoes) porDisco.set(edicao.albumKey, [...(porDisco.get(edicao.albumKey) ?? []), edicao]);
  for (const [albumKey, saidas] of porDisco) {
    const datadas = saidas.every((edicao) => edicao.completo) ? [] : (voltas.get(albumKey) ?? []).map((volta) => ({ ...volta, dia: diaDe(volta.at) }));
    saidas.forEach((edicao, k) => {
      const antes = saidas[k - 1], conta = !(antes?.devolvido && fecharam.has(antes.id));
      if (edicao.completo) { fecharam.set(edicao.id, { dia: edicao.dayKey, depois: false, conta }); return; }
      const ate = saidas[k + 1]?.dayKey;
      const dela = datadas.filter((volta) => volta.dia > edicao.dayKey && (ate === undefined || volta.dia < ate));
      const at = completouEm(edicao.ouvidas, dela, edicao.total);
      if (at !== null) fecharam.set(edicao.id, { dia: diaDe(at), depois: true, conta });
    });
  }
  return fecharam;
}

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
