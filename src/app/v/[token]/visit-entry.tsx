"use client";

import { useState } from "react";
import styles from "@/app/login/login.module.css";

/** O botão que abre a visita. É um POST: prévia de link em chat não abre sessão sozinha. */
export function VisitEntry({ token, label = "entrar pelo clássico do dia" }: { token: string; label?: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function enter() {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch("/api/auth/visit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token }) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || "Não deu pra abrir a visita.");
      if (data.owner) {
        setMessage("Tu já tá na tua conta. Pra ver como visitante, abre este link numa janela anônima.");
        setBusy(false);
        return;
      }
      window.location.replace("/classicos");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Não deu pra abrir a visita.");
      setBusy(false);
    }
  }

  return (
    <div className={styles.form}>
      {message && <p role="status" className={styles.error}>{message}</p>}
      <button type="button" onClick={enter} disabled={busy} className={styles.submit}>
        <span>{busy ? "Abrindo a sala…" : label}</span>
        <span className={styles.submitArrow} aria-hidden="true">{busy ? "···" : "→"}</span>
      </button>
    </div>
  );
}
