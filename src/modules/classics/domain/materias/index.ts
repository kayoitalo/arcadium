import { editionlessTitle, recordingText } from "@/lib/music/recording-match";
import type { ClassicStory } from "../story";
import type { Materia } from "./tipo";
import { LOTE_01 } from "./lote-01";
import { LOTE_02 } from "./lote-02";
import { LOTE_03 } from "./lote-03";
import { LOTE_04 } from "./lote-04";
import { LOTE_05 } from "./lote-05";
import { LOTE_06 } from "./lote-06";
import { LOTE_07 } from "./lote-07";
import { LOTE_08 } from "./lote-08";
import { LOTE_09 } from "./lote-09";
import { LOTE_10 } from "./lote-10";
import { LOTE_11 } from "./lote-11";
import { LOTE_12 } from "./lote-12";
import { LOTE_13 } from "./lote-13";
import { LOTE_14 } from "./lote-14";
import { LOTE_15 } from "./lote-15";
import { LOTE_16 } from "./lote-16";
import { LOTE_17 } from "./lote-17";
import { LOTE_18 } from "./lote-18";
import { LOTE_19 } from "./lote-19";
import { LOTE_20 } from "./lote-20";
import { LOTE_21 } from "./lote-21";

/** Todas as matérias escritas à mão, pela chave do disco na estante. */
export const MATERIAS: Record<string, Materia> = { ...LOTE_01, ...LOTE_02, ...LOTE_03, ...LOTE_04, ...LOTE_05, ...LOTE_06, ...LOTE_07, ...LOTE_08, ...LOTE_09, ...LOTE_10, ...LOTE_11, ...LOTE_12, ...LOTE_13, ...LOTE_14, ...LOTE_15, ...LOTE_16, ...LOTE_17, ...LOTE_18, ...LOTE_19, ...LOTE_20, ...LOTE_21 };

const chave = (nome: string) => recordingText(editionlessTitle(nome));

/**
 * A faixa (contando de 1) que um nome da matéria aponta na edição do dia;
 * 0 quando não acha ou acha mais de uma. Primeiro o nome igual; depois um
 * nome dentro do outro ("Acknowledgement" em "A Love Supreme, Pt. I – Acknowledgement").
 */
export function faixaDe(nome: string, tracks: Array<{ name: string }>): number {
  const alvo = chave(nome);
  if (!alvo) return 0;
  const chaves = tracks.map((track) => chave(track.name));
  const igual = chaves.indexOf(alvo);
  if (igual >= 0) return igual + 1;
  const dentro = chaves.map((k, i) => (` ${k} `.includes(` ${alvo} `) || ` ${alvo} `.includes(` ${k} `) ? i : -1)).filter((i) => i >= 0);
  return dentro.length === 1 ? dentro[0] + 1 : 0;
}

/** A matéria do disco no formato da página, com as faixas já numeradas pela edição do dia. */
export function materiaDoDisco(albumKey: string, tracks: Array<{ name: string }>): ClassicStory | null {
  const materia = MATERIAS[albumKey];
  if (!materia || !tracks.length) return null;
  const tres = materia.tres.map((row) => ({ faixa: faixaDe(row.faixa, tracks), por: row.por })).filter((row) => row.faixa > 0);
  const notas = Object.entries(materia.notas).map(([nome, nota]) => ({ faixa: faixaDe(nome, tracks), nota }))
    .filter((row) => row.faixa > 0).sort((x, y) => x.faixa - y.faixa);
  return { abre: materia.abre, secoes: materia.secoes, tres, notas, curiosidades: materia.curiosidades };
}

/** As manchetes próprias do disco, se ele tem matéria escrita à mão. */
export const manchetesDoDisco = (albumKey: string): Materia["manchetes"] | null => MATERIAS[albumKey]?.manchetes ?? null;
