"use client";

/* O fio da semana: a pista e o palpite enquanto corre; o segredo quando fecha. */

import { useEffect, useState } from "react";
import { coverProxyUrl } from "@/lib/cover";
import type { FioNaFolha } from "@/modules/classics/application/classics-view";
import jornal from "./jornal.module.css";
import styles from "./fio.module.css";

/** O palpite mora neste aparelho: é um bilhete do leitor pra ele mesmo, não conta ponto. */
const PALPITE_KEY = "arcadium:classicos:palpite";
const PALPITE_MAX = 140;
const lePalpite = (id: string) => { try { return window.localStorage.getItem(`${PALPITE_KEY}:${id}`) ?? ""; } catch { return ""; } };
const guardaPalpite = (id: string, texto: string) => {
  try { if (texto) window.localStorage.setItem(`${PALPITE_KEY}:${id}`, texto); else window.localStorage.removeItem(`${PALPITE_KEY}:${id}`); } catch { /* aparelho sem espaço: o palpite fica só na tela */ }
};
const POR_EXTENSO = ["", "um", "dois", "três", "quatro"];

export function FioDaSemana({ fio, soLer = false }: { fio: FioNaFolha; soLer?: boolean }) {
  const [palpite, setPalpite] = useState("");
  useEffect(() => { setPalpite(lePalpite(fio.id)); }, [fio.id]);
  if (fio.estado === "fechado") {
    return (
      <section className={styles.fechado} aria-label={`O fio da semana: ${fio.segredo}`}>
        <h2>O fio da semana</h2>
        <h3>{fio.segredo}</h3>
        <ul className={styles.capas}>
          {fio.discos.map((disco) => {
            const capa = coverProxyUrl(disco.artworkUrl);
            return <li key={disco.albumKey}><i style={{ backgroundImage: capa ? `url("${capa}")` : undefined }} aria-hidden="true" /><span><b>{disco.title}</b>{disco.artist}</span></li>;
          })}
        </ul>
        <p className={styles.texto}>{fio.fecho}</p>
        {palpite && !soLer && <p className={styles.palpitou}>Teu palpite foi: {palpite}</p>}
      </section>
    );
  }
  return (
    <section>
      <h2>O fio da semana</h2>
      <p className={styles.texto}>{POR_EXTENSO[fio.discos][0].toUpperCase() + POR_EXTENSO[fio.discos].slice(1)} discos destes dias têm um segredo em comum.</p>
      <p className={styles.pista}>{fio.pista}</p>
      {!soLer && <label className={styles.palpite}>
        <span className={jornal.caps}>teu palpite</span>
        <input type="text" value={palpite} maxLength={PALPITE_MAX} placeholder="o que liga eles?" autoComplete="off"
          onChange={(e) => { setPalpite(e.target.value); guardaPalpite(fio.id, e.target.value.trim()); }} />
      </label>}
      <p className={styles.quando}>{fio.fechaHoje ? "O disco de hoje é o último deles: quando ele terminar, o segredo abre aqui." : "O segredo abre quando o último deles terminar."}</p>
    </section>
  );
}
