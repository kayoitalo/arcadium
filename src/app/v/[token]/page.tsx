import { LoginStory } from "@/app/login/login-story";
import styles from "@/app/login/login.module.css";
import { authConfigured } from "@/lib/security/session";
import { usableInvite } from "@/lib/security/visitor-invite";
import { VisitEntry } from "./visit-entry";

export const dynamic = "force-dynamic";
// o token mora no endereço: nada de levar ele adiante no Referer, nem de indexar a página
export const metadata = { title: "Visita · Arcadium", referrer: "no-referrer", robots: { index: false, follow: false } };

/** A porta da visita: diz de quem é a sala e o que dá pra fazer nela, antes de abrir a sessão. */
export default async function VisitPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const invite = authConfigured() ? await usableInvite(token).catch(() => null) : null;
  const owner = invite?.user.displayName?.trim() || null;
  // o convite de amigo abre o Clássico dele, não a sala do dono
  const amigo = invite?.guestUserId ? { nome: invite.guest?.displayName?.trim() || null } : null;
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <p className={styles.wordmark}>arcadium</p>
      </header>
      <div className={styles.layout}>
        <LoginStory />
        <section className={styles.entry} aria-labelledby="visit-title">
          {invite && amigo ? (
            <>
              <h2 id="visit-title" className={styles.entryTitle}>{amigo.nome ? `${amigo.nome}, ` : ""}{owner ? `${owner} te chamou pro Clássico.` : "te chamaram pro Clássico."}</h2>
              <p className={styles.status}>
                Um disco por dia, de segunda a sábado, ouvido do começo ao fim, contado num jornal. O teu Clássico é teu: os mesmos discos, com a ordem e o placar só teus. Na entrada tu escolhe os estilos que topa.
              </p>
              <VisitEntry token={token} label="abrir o meu clássico" />
              <p className={styles.privateNote}>Quem te convidou não vê tuas notas nem tuas críticas, só quantos discos tu já ouviu. Guarda este link: é por ele que tu volta.</p>
            </>
          ) : invite ? (
            <>
              <h2 id="visit-title" className={styles.entryTitle}>{owner ? `Entra: essa é a sala de ${owner}.` : "Entra, a sala tá aberta."}</h2>
              <p className={styles.status}>
                Tu vai ver a escuta de outra pessoa: o disco clássico do dia, o que ela anda ouvindo e o que o amigo escreveu sobre isso. Só olhar, nada aqui muda a conta dela.
              </p>
              <VisitEntry token={token} />
              <p className={styles.privateNote}>A visita dura um dia. O que toca agora e as últimas horas ficam de fora.</p>
            </>
          ) : (
            <>
              <h2 id="visit-title" className={styles.entryTitle}>Esse convite fechou.</h2>
              <p role="status" className={styles.status}>O link venceu ou foi revogado. Pede um novo pra quem te mandou.</p>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
