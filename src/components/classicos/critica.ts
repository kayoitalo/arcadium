"use client";

import { useState } from "react";
import type { ClassicReview, Critica, Familiaridade } from "@/modules/classics/domain/review";

/** Manda a crítica; com `volta`, a que valia fica guardada em vez de ser reescrita. */
export type SalvaCritica = (albumKey: string, critica: Critica, volta: boolean) => Promise<boolean>;

const VAZIA: Critica = { rating: null, comment: null, familiaridade: null, contexto: null };

/** O rascunho da crítica, o mesmo na folha e no caderno da sala. */
export function useRascunho(albumKey: string, review: ClassicReview | null, onSalvar: SalvaCritica) {
  const [nota, setNota] = useState(review?.rating ?? null);
  const [texto, setTexto] = useState(review?.comment ?? "");
  const [familiaridade, setFamiliaridade] = useState<Familiaridade | null>(review?.familiaridade ?? null);
  const [contexto, setContexto] = useState(review?.contexto ?? "");
  const [volta, setVolta] = useState(false);
  const [estado, setEstado] = useState<"" | "salvando" | "salvo" | "falhou">("");
  const poe = (de: Critica) => { setNota(de.rating); setTexto(de.comment ?? ""); setFamiliaridade(de.familiaridade); setContexto(de.contexto ?? ""); setEstado(""); };
  const mexe = <T,>(set: (valor: T) => void) => (valor: T) => { set(valor); setEstado(""); };
  const agora: Critica = { rating: nota, comment: texto.trim() || null, familiaridade, contexto: contexto.trim() || null };
  const base = volta ? VAZIA : review ?? VAZIA;
  return {
    nota, texto, familiaridade, contexto, volta, estado,
    setNota: mexe(setNota), setTexto: mexe(setTexto), setFamiliaridade: mexe(setFamiliaridade), setContexto: mexe(setContexto),
    vazia: !agora.rating && !agora.comment && !agora.familiaridade && !agora.contexto,
    mudou: agora.rating !== base.rating || agora.comment !== base.comment || agora.familiaridade !== base.familiaridade || agora.contexto !== base.contexto,
    /** A folha em branco de uma volta: a crítica que valia continua guardada. */
    comecarVolta: () => { poe(VAZIA); setVolta(true); },
    /** Volta pro que está publicado. */
    restaurar: () => { poe(review ?? VAZIA); setVolta(false); },
    salvar: async () => {
      setEstado("salvando");
      const ok = await onSalvar(albumKey, agora, volta);
      setEstado(ok ? "salvo" : "falhou");
      if (ok) setVolta(false);
      return ok;
    },
  };
}
