"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { thumbProxyUrl } from "@/lib/cover";
import { privateFetch } from "@/lib/http/private-fetch";
import type { ClassicChamada, ClassicsView } from "@/modules/classics/application/classics-view";
import { guardarFolha } from "./chegada";
import styles from "./chamada.module.css";

export type Folha = Pick<ClassicChamada, "artworkUrl" | "chapeu" | "h">;

/**
 * Na conversa, a chamada do jornal: o disco de hoje e a manchete, um clique até
 * a banca. Primeiro a folha dobrada, que só lê o banco e chega logo; a folha
 * inteira vem atrás, com o que tocou agora, e fica guardada: a aba do Clássico
 * abre com ela. Quem busca é a tela, uma vez só: a chamada fica no lugar
 * enquanto a conversa carrega, chega ou falha.
 */
export function useChamadaDoClassico(): Folha | null {
  const [folha, setFolha] = useState<Folha | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const ler = async <T,>(url: string): Promise<T | null> => {
      try {
        const response = await privateFetch(url, { signal: controller.signal, cache: "no-store" });
        return response.ok ? ((await response.json()) as T) : null;
      } catch { return null; }
    };
    void ler<{ chamada: ClassicChamada | null }>("/api/classics?chamada").then((dobrada) => {
      // a folha inteira já chegou: a dobrada sabe menos
      if (dobrada?.chamada && !controller.signal.aborted) setFolha((atual) => atual ?? dobrada.chamada);
    });
    void ler<ClassicsView>("/api/classics").then((view) => {
      if (!view || controller.signal.aborted) return;
      setFolha({ artworkUrl: view.today.edition?.artworkUrl ?? null, chapeu: view.today.headline.chapeu, h: view.today.headline.h });
      guardarFolha(view, false);
    });
    return () => controller.abort();
  }, []);
  return folha;
}

/** Sem jornal, nada aparece. */
export function ChamadaDoClassico({ folha }: { folha: Folha | null }) {
  if (!folha) return null;
  const capa = thumbProxyUrl(folha.artworkUrl);
  return (
    <Link href="/classicos" className={styles.chamada} aria-label={`O Clássico de hoje: ${folha.h.replace(/\*/g, "")}. Ler o jornal.`}>
      {capa ? <img src={capa} alt="" className={styles.capa} width={52} height={52} /> : <span className={styles.capa} aria-hidden="true" />}
      <span className={styles.texto}>
        <span className={styles.chapeu}>O Clássico · {folha.chapeu}</span>
        <span className={styles.h}>{folha.h.split("*").map((parte, i) => (i % 2 ? <mark key={i}>{parte}</mark> : parte))}</span>
      </span>
      <span className={styles.ler} aria-hidden="true">ler →</span>
    </Link>
  );
}
