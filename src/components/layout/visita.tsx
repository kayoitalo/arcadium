"use client";

import { createContext, useContext, type ReactNode } from "react";

/** Quem está olhando entrou por convite de visita: vê a escuta do dono e não mexe em nada. */
export interface Visita { dono: string | null }

/**
 * Quem está olhando entrou por convite de amigo: o Clássico é dele, numa conta
 * própria, e o resto do app (a escuta do dono) fica fechado. `cadernos` vazio
 * é quem ainda não passou pelo guia de entrada.
 */
export interface Amigo { nome: string | null; dono: string | null; cadernos: string[] }

const VisitaContext = createContext<Visita | null>(null);
const AmigoContext = createContext<Amigo | null>(null);

export function VisitaProvider({ visita, amigo = null, children }: { visita: Visita | null; amigo?: Amigo | null; children: ReactNode }) {
  return <VisitaContext.Provider value={visita}><AmigoContext.Provider value={amigo}>{children}</AmigoContext.Provider></VisitaContext.Provider>;
}

/** A visita em curso, ou null quando quem olha é o dono (ou um amigo, que tem o Clássico próprio). */
export const useVisita = () => useContext(VisitaContext);

/** O amigo convidado em curso, ou null. */
export const useAmigo = () => useContext(AmigoContext);
