import type { Ceu as Tipo } from "@/modules/classics/domain/previsao";
import styles from "./jornal.module.css";

/** A nuvem do jornal; `y` sobe ela pra dar lugar à chuva embaixo. */
const nuvem = (y = 0) => (
  <path transform={`translate(0 ${y})`} d="M13 41h27a9 9 0 0 0 0-18 12 12 0 0 0-23-3 10 10 0 0 0-4 21z" style={{ fill: "var(--folha)" }} stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
);
const sol = (
  <g className={styles.sol}><circle cx="27" cy="27" r="10" fill="none" stroke="currentColor" strokeWidth="3" /><path d="M27 4v7M27 43v7M4 27h7M43 27h7M10.7 10.7l5 5M38.3 38.3l5 5M10.7 43.3l5-5M38.3 15.7l5-5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" /></g>
);

/** O desenho do céu da previsão, no traço do jornal: linha de 3, cor da tinta. */
export function Ceu({ tipo }: { tipo: Tipo }) {
  return (
    <svg viewBox="0 0 54 54" aria-hidden="true" className={styles.ceu} data-ceu={tipo}>
      {tipo === "sol" && sol}
      {tipo === "parcial" && <><g transform="translate(-6 -7)">{sol}</g>{nuvem(4)}</>}
      {tipo === "nuvem" && nuvem(-2)}
      {tipo === "chuva" && <>{nuvem(-10)}<g className={styles.chuva} stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M19 37l-3 6M28 37l-3 6M37 37l-3 6M23 46l-2 4M32 46l-2 4" /></g></>}
      {tipo === "garoa" && <>{nuvem(-10)}<g className={styles.chuva} fill="currentColor"><circle cx="18" cy="39" r="1.7" /><circle cx="27" cy="42" r="1.7" /><circle cx="36" cy="39" r="1.7" /><circle cx="22" cy="48" r="1.7" /><circle cx="31" cy="49" r="1.7" /></g></>}
      {tipo === "granizo" && <>{nuvem(-10)}<g className={styles.chuva} fill="none" stroke="currentColor" strokeWidth="2.4"><circle cx="18" cy="40" r="2.6" /><circle cx="29" cy="45" r="2.6" /><circle cx="38" cy="39" r="2.6" /></g></>}
      {tipo === "tempestade" && <>{nuvem(-10)}<path className={styles.raio} d="M29 33l-8 10h6l-4 9 11-13h-6l4-6z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" /></>}
      {tipo === "neblina" && <g className={styles.neblina} stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M9 17h30M15 26h32M7 35h34M17 44h26" /></g>}
      {tipo === "lua" && <><path d="M31 9a18 18 0 1 0 15 27a14 14 0 0 1-15-27z" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" /><g className={styles.estrela} fill="currentColor"><circle cx="40" cy="12" r="1.8" /><circle cx="47" cy="22" r="1.4" /></g></>}
      {tipo === "vento" && <g className={styles.vento} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round"><path d="M6 19h26a5 5 0 1 0-5-5M6 29h34a6 6 0 1 1-6 6M6 39h18" /></g>}
    </svg>
  );
}
