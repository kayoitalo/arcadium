"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { coverProxyUrl } from "@/lib/cover";
import { privateFetch } from "@/lib/http/private-fetch";
import type { ClassicsView } from "@/modules/classics/application/classics-view";
import styles from "./chamada.module.css";

/** Na conversa, a chamada do jornal: o disco de hoje e a manchete, um clique até a banca. Sem jornal, nada aparece. */
export function ChamadaDoClassico() {
  const [view, setView] = useState<ClassicsView | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void privateFetch("/api/classics", { signal: controller.signal, cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((payload) => { if (payload) setView(payload as ClassicsView); })
      .catch(() => {});
    return () => controller.abort();
  }, []);
  if (!view) return null;
  const { today } = view, capa = coverProxyUrl(today.edition?.artworkUrl);
  // no domingo sem disco novo, a chamada é a da fita
  const { chapeu, h } = view.domingo ? { chapeu: "domingo", h: "A *fita* da semana" } : today.headline;
  return (
    <Link href="/classicos" className={styles.chamada} aria-label={`O Clássico de hoje: ${h.replace(/\*/g, "")}. Ler o jornal.`}>
      {capa ? <img src={capa} alt="" className={styles.capa} width={52} height={52} /> : <span className={styles.capa} aria-hidden="true" />}
      <span className={styles.texto}>
        <span className={styles.chapeu}>O Clássico · {chapeu}</span>
        <span className={styles.h}>{h.split("*").map((parte, i) => (i % 2 ? <mark key={i}>{parte}</mark> : parte))}</span>
      </span>
      <span className={styles.ler} aria-hidden="true">ler →</span>
    </Link>
  );
}
