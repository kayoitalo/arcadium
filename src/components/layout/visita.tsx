"use client";

import { createContext, useContext, type ReactNode } from "react";

/** Quem está olhando entrou por convite: vê a escuta do dono e não mexe em nada. */
export interface Visita { dono: string | null }

const VisitaContext = createContext<Visita | null>(null);

export function VisitaProvider({ visita, children }: { visita: Visita | null; children: ReactNode }) {
  return <VisitaContext.Provider value={visita}>{children}</VisitaContext.Provider>;
}

/** A visita em curso, ou null quando quem olha é o dono. */
export const useVisita = () => useContext(VisitaContext);
