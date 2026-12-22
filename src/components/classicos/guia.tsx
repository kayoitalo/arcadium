"use client";

import { useEffect, useState } from "react";
import { privateFetch } from "@/lib/http/private-fetch";
import type { CadernoDoGuia } from "@/modules/classics/domain/guia";
import jornal from "./jornal.module.css";
import styles from "./guia.module.css";

interface Dados { guia: CadernoDoGuia[]; porta: string; cadernos: string[] }

/**
 * A entrada do amigo convidado no Clássico: como o jornal funciona e o guia
 * dos cadernos, na ordem sugerida, pra ele escolher o que topa ouvir. A mistura
 * sorteia só entre os escolhidos; dá pra voltar aqui e trocar quando quiser.
 */
export function Guia({ dono, primeiraVez, onPronto, onFechar }: { dono: string | null; primeiraVez: boolean; onPronto: () => void; onFechar?: () => void }) {
  const [dados, setDados] = useState<Dados | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    void privateFetch("/api/classics?guia", { cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.guia) throw new Error(payload?.error ?? "O guia não abriu agora.");
        setDados(payload as Dados);
        setMarcados(new Set((payload as Dados).cadernos));
      })
      .catch((cause) => { if (!controller.signal.aborted) setErro(cause instanceof Error ? cause.message : "O guia não abriu agora."); });
    return () => controller.abort();
  }, []);

  const alterna = (genre: string) => setMarcados((atual) => {
    const novo = new Set(atual);
    if (novo.has(genre)) novo.delete(genre); else novo.add(genre);
    return novo;
  });

  async function guardar() {
    setGuardando(true); setErro(null);
    try {
      const response = await privateFetch("/api/classics", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "CADERNOS", cadernos: [...marcados] }) });
      const payload = await response.json().catch(() => null);
      if (!response.ok) throw new Error(payload?.error ?? "Não deu pra guardar agora.");
      onPronto();
    } catch (cause) {
      setErro(cause instanceof Error ? cause.message : "Não deu pra guardar agora.");
      setGuardando(false);
    }
  }

  const ordem = dados?.guia ?? [];
  const tres = ordem.slice(0, 3).map((caderno) => caderno.genre);

  return (
    <div className={jornal.wrap}>
      <div className={`${jornal.folha} ${styles.folha}`}>
        <header className={styles.topo}>
          <p className={jornal.caps}>{primeiraVez ? "edição de boas-vindas" : "os teus cadernos"}</p>
          <h1 className={styles.titulo}>O Clássico</h1>
          <p className={styles.sub}>Um disco por dia, ouvido do começo ao fim, contado num jornal.</p>
        </header>

        {primeiraVez && (
          <section className={styles.como} aria-labelledby="guia-como">
            <h2 id="guia-como" className={jornal.caps}>Como funciona</h2>
            <ol>
              <li><b>Um disco por dia.</b> De segunda a sábado sai um disco que mudou alguma coisa, com a ordem das faixas e uma matéria sobre ele. A estante é a mesma da jornada {dono ? `de ${dono}` : "de quem te convidou"}, mas a tua ordem é só tua.</li>
              <li><b>A semana pode ter um segredo.</b> Alguns discos dela têm algo em comum. O jornal dá uma pista, e conta o segredo quando o último deles termina. Domingo não tem disco novo: sai uma fita com uma faixa de cada disco da semana.</li>
              <li><b>Tu marca o que ouviu.</b> Ouviu uma faixa, aperta &quot;ouvi&quot; no boletim. Ouviu o disco de uma vez, tem um botão pra isso. O jornal conta: faixas, minutos, se foi na ordem.</li>
              <li><b>O placar é só teu.</b> A estante, as coleções e a sequência de dias são da tua conta. Ninguém vê tuas notas nem tuas críticas; quem te convidou só sabe quantos discos tu já ouviu.</li>
            </ol>
          </section>
        )}

        <section className={styles.cadernos} aria-labelledby="guia-cadernos">
          <div className={styles.cadernosTopo}>
            <h2 id="guia-cadernos" className={jornal.caps}>Os cadernos, na ordem que a gente sugere</h2>
            <p>Escolhe os estilos que tu topa. Os discos saem só deles, e a mistura sorteia entre eles. {dados?.porta}</p>
            <div className={styles.atalhos}>
              <button type="button" className={jornal.edicao2} onClick={() => setMarcados(new Set(tres))} disabled={!dados}>só os três primeiros</button>
              <button type="button" className={jornal.edicao2} onClick={() => setMarcados(new Set(ordem.map((caderno) => caderno.genre)))} disabled={!dados}>todos</button>
              <button type="button" className={jornal.edicao2} onClick={() => setMarcados(new Set())} disabled={!dados || !marcados.size}>limpar</button>
            </div>
          </div>
          {!dados && !erro && <p className={jornal.caps} role="status">abrindo o guia…</p>}
          <ol className={styles.lista}>
            {ordem.map((caderno) => {
              const on = marcados.has(caderno.genre);
              return (
                <li key={caderno.genre}>
                  <button type="button" className={styles.caderno} aria-pressed={on} onClick={() => alterna(caderno.genre)}>
                    <span className={styles.n} aria-hidden="true">{String(caderno.ordem).padStart(2, "0")}</span>
                    <span className={styles.corpo}>
                      <span className={styles.nome}>{caderno.label} <small>{caderno.discos} discos</small></span>
                      <span className={styles.linha}>{caderno.linha}</span>
                      <span className={styles.primeiros}>Tem, por exemplo: {caderno.primeiros.map((disco) => `${disco.title} (${disco.artist}, ${disco.year})`).join(" · ")}</span>
                    </span>
                    <span className={styles.marca} aria-hidden="true">{on ? "✓" : "+"}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>

        <footer className={styles.pe}>
          {erro && <p role="alert" className={styles.erro}>{erro}</p>}
          <p className={styles.conta} role="status">{marcados.size ? `${marcados.size} ${marcados.size === 1 ? "caderno" : "cadernos"} escolhidos` : "nenhum caderno ainda"}</p>
          {onFechar && <button type="button" className={jornal.fb} onClick={onFechar}>voltar pro jornal</button>}
          <button type="button" className={`${jornal.fb} ${styles.vai}`} disabled={!marcados.size || guardando} onClick={() => void guardar()}>
            {guardando ? "guardando…" : primeiraVez ? "abrir o primeiro jornal" : "guardar os cadernos"}
          </button>
        </footer>
      </div>
    </div>
  );
}
