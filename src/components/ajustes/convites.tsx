"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { privateFetch } from "@/lib/http/private-fetch";
import { Resposta, Respostas } from "@/components/amigo/fala";
import type { InviteKind, InviteSummary } from "@/lib/security/visitor-invite";
import type { PlacarDoAmigo } from "@/modules/classics/application/amigos";
import styles from "./ajustes.module.css";

const VALIDADES: Array<{ days: 1 | 7 | 30 | null; label: string }> = [
  { days: 1, label: "um dia" },
  { days: 7, label: "uma semana" },
  { days: 30, label: "um mês" },
  { days: null, label: "até eu revogar" },
];

const TIPOS: Array<{ kind: InviteKind; label: string }> = [
  { kind: "visita", label: "visita, só ler" },
  { kind: "amigo", label: "amigo, o clássico dele" },
];

/** O que o dono vê do Clássico de um amigo: só o placar. */
function placar(amigo: PlacarDoAmigo | undefined): string {
  if (!amigo || (!amigo.cadernos && !amigo.ultimo)) return "ainda não abriu o clássico";
  if (!amigo.dias) return `escolheu ${amigo.cadernos} ${amigo.cadernos === 1 ? "caderno" : "cadernos"}, nenhum disco ouvido ainda`;
  return `${amigo.dias} ${amigo.dias === 1 ? "disco começado" : "discos começados"}, ${amigo.inteiros} ${amigo.inteiros === 1 ? "inteiro" : "inteiros"}`;
}

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function situacao(invite: InviteSummary): string {
  if (invite.active) return invite.expiresAt ? `vale até ${quando(invite.expiresAt)}` : "vale até você revogar";
  return invite.expiresAt && new Date(invite.expiresAt) <= new Date() ? "venceu" : "revogado";
}

/**
 * Os convites: a visita abre o Arcadium só pra ler, pelo clássico do dia; o
 * de amigo abre o Clássico dele, numa conta própria, com a mesma estante,
 * a ordem e o placar dele. O endereço completo aparece uma vez, na hora de
 * criar; depois fica só o nome, a validade, o uso e, do amigo, o placar.
 */
export function Convites() {
  const [invites, setInvites] = useState<InviteSummary[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [label, setLabel] = useState("");
  const [days, setDays] = useState<1 | 7 | 30 | null>(7);
  const [kind, setKind] = useState<InviteKind>("visita");
  const [amigos, setAmigos] = useState<Record<string, PlacarDoAmigo>>({});
  const [busy, setBusy] = useState(false);
  const [novo, setNovo] = useState<string | null>(null);
  const [copiado, setCopiado] = useState(false);

  const carregar = useCallback(async () => {
    try {
      const response = await privateFetch("/api/visitor-invites", { cache: "no-store" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não consegui ler os convites.");
      setInvites(data.invites);
      setAmigos(data.amigos ?? {});
    } catch (cause) { setErro(cause instanceof Error ? cause.message : "Não consegui ler os convites."); }
  }, []);
  useEffect(() => { void carregar(); }, [carregar]);

  async function criar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!label.trim()) return;
    setBusy(true); setErro(null); setNovo(null); setCopiado(false);
    try {
      const response = await privateFetch("/api/visitor-invites", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ label: label.trim(), days, kind }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Não consegui criar o convite.");
      setNovo(`${window.location.origin}${data.path}`);
      setLabel("");
      await carregar();
    } catch (cause) { setErro(cause instanceof Error ? cause.message : "Não consegui criar o convite."); }
    finally { setBusy(false); }
  }

  async function revogar(id: string) {
    setBusy(true); setErro(null);
    try {
      const response = await privateFetch("/api/visitor-invites", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
      if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || "Não consegui revogar.");
      await carregar();
    } catch (cause) { setErro(cause instanceof Error ? cause.message : "Não consegui revogar."); }
    finally { setBusy(false); }
  }

  async function copiar() {
    if (!novo) return;
    try { await navigator.clipboard.writeText(novo); setCopiado(true); } catch { setCopiado(false); }
  }

  return (
    <>
      <p className={styles.hint}>
        Um link de visita abre o teu Arcadium só pra ler, entrando pelo clássico do dia. Quem visita vê a conversa, o retrato, o ano e
        o histórico, mas não o que toca agora nem as últimas doze horas. Descobrir, ajustes e tudo que grava ficam contigo.
      </p>
      <p className={styles.hint}>
        Um link de amigo abre o Clássico pra ele, com conta própria: os mesmos discos, numa ordem só dele, e o placar dele. Ele escolhe os
        estilos num guia de entrada e marca o que ouviu. Não vê nada da tua escuta; tu só vê quantos discos ele já ouviu.
      </p>
      <ul className={styles.choices} role="group" aria-label="Tipo de convite">
        {TIPOS.map((option) => (
          <li key={option.kind}>
            <button type="button" disabled={busy} aria-pressed={kind === option.kind} onClick={() => { setKind(option.kind); if (option.kind === "amigo") setDays(null); }}>{option.label}</button>
          </li>
        ))}
      </ul>
      <form className={styles.form} onSubmit={criar}>
        <label className={styles.field}>
          <span>pra quem é o link</span>
          <input type="text" value={label} maxLength={60} onChange={(event) => setLabel(event.target.value)} placeholder={kind === "amigo" ? "o nome do amigo" : "portfólio, um amigo…"} disabled={busy} />
        </label>
        <ul className={styles.choices} role="group" aria-label="Validade do link">
          {VALIDADES.map((option) => (
            <li key={option.label}>
              <button type="button" disabled={busy} aria-pressed={days === option.days} onClick={() => setDays(option.days)}>{option.label}</button>
            </li>
          ))}
        </ul>
        <Respostas inline label="Convite">
          <Resposta submit disabled={busy || !label.trim()} primary>{busy ? "criando…" : "criar link"}</Resposta>
        </Respostas>
      </form>
      {novo && (
        <div className={styles.convitesNovo} role="status">
          <code>{novo}</code>
          <p className={styles.small}>Copia agora: o endereço completo só aparece desta vez.</p>
          <Respostas inline label="Link novo">
            <Resposta onClick={copiar}>{copiado ? "copiado" : "copiar link"}</Resposta>
          </Respostas>
        </div>
      )}
      {erro && <p role="alert" className={styles.fieldError}>{erro}</p>}
      {invites && invites.length > 0 && (
        <ul className={styles.convites} aria-label="Convites">
          {invites.map((invite) => (
            <li key={invite.id} data-ativo={invite.active || undefined}>
              <div>
                <b>{invite.label}</b>
                <span className={styles.small}>
                  {invite.kind === "amigo" ? "amigo" : "visita"} · {situacao(invite)} · {invite.visits === 1 ? "1 entrada" : `${invite.visits} entradas`}{invite.lastUsedAt ? `, a última em ${quando(invite.lastUsedAt)}` : ""}
                </span>
                {invite.kind === "amigo" && <span className={styles.small}>{placar(amigos[invite.id])}</span>}
              </div>
              {invite.active && <button type="button" className={styles.convitesRevogar} disabled={busy} onClick={() => void revogar(invite.id)}>revogar</button>}
            </li>
          ))}
        </ul>
      )}
      {invites && invites.length === 0 && <p className={styles.small}>Nenhum link ainda.</p>}
    </>
  );
}
