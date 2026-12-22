"use client";

/* A folha do domingo: sem disco novo, a fita com uma faixa de cada disco da semana e o segredo que abriu nela. */

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { MotionConfig, motion } from "framer-motion";
import { coverProxyUrl } from "@/lib/cover";
import type { ClassicsView, DomingoDaFita } from "@/modules/classics/application/classics-view";
import { useVisita } from "@/components/layout/visita";
import { CartaoMes, type Navega } from "./cartao-mes";
import { FioDaSemana } from "./fio";
import { mmss } from "./kit";
import { Masthead, Risquinhos, Vitrola } from "./jornal-partes";
import { PLAY_TEXTO, pedeAoSpotify } from "./no-spotify";
import { preparaEstante } from "./previa-estante";
import jornal from "./jornal.module.css";
import styles from "./domingo.module.css";

/** O papel do domingo não leva a cor de capa nenhuma: é o cru, de dia e de noite. */
const PAPEL = { dia: "#ebe6da", noite: "#1a1917" };

export function Domingo({ view, domingo, noite, onEdicao, onDisco, puxando, cal, onCadernos, semSinal }: {
  view: ClassicsView; domingo: DomingoDaFita; noite: boolean; onEdicao: () => void; onDisco: () => void; puxando: boolean; cal: Navega; onCadernos?: () => void; semSinal: boolean;
}) {
  const visita = useVisita() !== null;
  const { fita } = domingo, papel = noite ? PAPEL.noite : PAPEL.dia;
  const minutos = Math.round(fita.reduce((soma, item) => soma + item.faixa.durationSec, 0) / 60);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const tocar = async () => {
    setPedindo(true); setAviso(null);
    const resposta = await pedeAoSpotify({ action: "FITA" });
    setAviso(PLAY_TEXTO[resposta?.outcome ?? "erro"] ?? PLAY_TEXTO.erro);
    setPedindo(false);
  };
  return (
    <MotionConfig reducedMotion="user">
      <motion.div className={jornal.wrap} style={{ "--folha": papel } as CSSProperties} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
        <div className={jornal.monte} aria-hidden="true"><i /><i /></div>
        <article className={jornal.folha} style={{ "--folha": papel } as CSSProperties} data-noite={noite || undefined} aria-label={`O Clássico de domingo, ${domingo.date}`}>
          <div className={jornal.miolo}>
            <header className={styles.cabeca}><Masthead /></header>
            <div className={`${jornal.datas} ${jornal.caps}`}>
              <span>{domingo.date}</span>
              {semSinal && <span role="status">sem sinal agora</span>}
              <button type="button" className={jornal.edicao2} aria-pressed={noite} onClick={onEdicao}>{noite ? "edição do dia" : "edição da noite"}</button>
            </div>

            <div className={jornal.grade}>
              <section className={jornal.lead}>
                <span className={jornal.chapeu}>Domingo</span>
                <h2 className={`${jornal.manchete} ${styles.manchete}`}>A <mark>fita</mark> da semana</h2>
                <p className={jornal.fina}>{fita.length
                  ? `Hoje não tem disco novo. Tem uma faixa de cada disco da semana, ${minutos} minutos ao todo.`
                  : "Hoje não tem disco novo, e a fita ficou em branco: nenhuma edição da semana chegou da gráfica."}</p>

                {fita.length > 0 && <ol className={styles.fita}>
                  {fita.map((item) => {
                    const capa = coverProxyUrl(item.artworkUrl);
                    return (
                      <li key={`${item.dayKey}-${item.slot}`} data-fio={item.doFio || undefined}>
                        <Link href={`/classicos/sala?dia=${item.dayKey}&slot=${item.slot}`} className={styles.capa} style={{ backgroundImage: capa ? `url("${capa}")` : undefined }} aria-label={`Ouvir ${item.title} na Sala`} />
                        <div>
                          <p className={styles.faixa}>{item.faixa.nome}{item.favorita && <span className={styles.fav} title="tua favorita"> ★<span className={styles.soLeitor}> tua favorita</span></span>}</p>
                          <p className={styles.disco}>{item.artist}, <button type="button" className={jornal.cita} disabled={cal.abrindo !== null} onClick={() => cal.onAbrir(item.dayKey, item.slot)}>{item.title}</button></p>
                          {item.porque && <p className={styles.porque}>Entrou {item.porque.replace(/\.$/, "")}.</p>}
                        </div>
                        <span className={styles.tempo}>{mmss(item.faixa.durationSec)}</span>
                      </li>
                    );
                  })}
                </ol>}
                {domingo.toca && !visita && <div className={styles.tocar}>
                  <button type="button" className={jornal.fb} disabled={pedindo} onClick={() => void tocar()}>{pedindo ? "chamando o Spotify…" : "tocar a fita no Spotify"}</button>
                  {aviso && <span role="status">{aviso}</span>}
                </div>}
              </section>

              <aside className={jornal.lateral}>
                {domingo.fios.map((fio) => <FioDaSemana key={fio.id} fio={fio} soLer={visita} />)}
                <section><h2>A temporada</h2>
                  <div className={jornal.temporada}>
                    <div><Risquinhos dias={view.season.streak} hoje={false} /><b>{view.season.streak}</b><span>{view.season.streak === 1 ? "dia na sequência" : "dias na sequência"}</span></div>
                    <div><b>{view.season.complete}</b><span>discos inteiros</span></div>
                    <div><b>{view.season.tacadas}</b><span>de uma tacada</span></div>
                  </div>
                </section>
                <section><CartaoMes month={view.month} papel={papel} aberto="" q={0} cal={cal} /></section>
                <section><Link className={jornal.estanteLink} href="/classicos/estante" onPointerEnter={preparaEstante} onFocus={preparaEstante} onTouchStart={preparaEstante}>tua estante <span aria-hidden="true">→</span></Link></section>
              </aside>
            </div>

            {(view.voltas?.length ?? 0) > 0 && <Vitrola voltas={view.voltas} />}
            <div className={jornal.bancas}>
              <p>Segunda nas bancas: {view.tomorrow.title}, {view.tomorrow.artist}</p>
              {!visita && <div className={jornal.grupo}>
                <button type="button" className={jornal.fb} disabled={puxando} onClick={onDisco}>{puxando ? "rodando…" : "quero disco hoje"}</button>
                {onCadernos && <button type="button" className={jornal.edicao2} onClick={onCadernos}>trocar os cadernos</button>}
              </div>}
            </div>
          </div>
        </article>
      </motion.div>
    </MotionConfig>
  );
}
