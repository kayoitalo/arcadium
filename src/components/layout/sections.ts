/** As telas do app, na ordem em que aparecem na navegação, com o nome que o amigo daria. */
export interface Section {
  href: string;
  label: string;
  /**
   * "classico": o jornal, a sala e a estante, que dividem a entrada do Clássico na barra.
   * "escuta": os teus números, que dividem uma entrada só na barra.
   * "conta": fica no canto, junto do Sair.
   */
  group?: "classico" | "escuta" | "conta";
}

/** O nome da entrada que junta as telas de números. */
export const ESCUTA = "tua escuta";
/** O nome da entrada que junta o jornal, a sala e a estante. */
export const CLASSICO = "o clássico";

/** As entradas da barra que abrem uma folha pendurada, com o nome que levam. */
export const GRUPOS: Record<"classico" | "escuta", string> = { classico: CLASSICO, escuta: ESCUTA };

export const SECTIONS: Section[] = [
  { href: "/overview", label: "conversa" },
  { href: "/classicos", label: "o jornal", group: "classico" },
  { href: "/classicos/sala", label: "a sala de escuta", group: "classico" },
  { href: "/classicos/estante", label: "a estante", group: "classico" },
  { href: "/discovery", label: "descobrir" },
  { href: "/taste-evolution", label: "o que mudou", group: "escuta" },
  { href: "/portrait", label: "teu retrato", group: "escuta" },
  { href: "/year", label: "teu ano", group: "escuta" },
  { href: "/history", label: "tudo que tocou", group: "escuta" },
  { href: "/settings", label: "ajustes", group: "conta" },
];

/** Telas só do dono: o descobrir (que busca em provedores e aprende com cada resposta) e os ajustes. */
const SO_DO_DONO = new Set(["/discovery", "/settings"]);

/** Quem olha: o dono, a visita (lê a escuta do dono) ou o amigo convidado (só o Clássico, o dele). */
export type Papel = "dono" | "visita" | "amigo";

/** As telas que quem olha pode abrir: na visita, sem as do dono; pro amigo, só as do Clássico. */
export const telasDe = (papel: Papel): Section[] =>
  papel === "amigo" ? SECTIONS.filter((section) => section.group === "classico")
    : papel === "visita" ? SECTIONS.filter((section) => !SO_DO_DONO.has(section.href)) : SECTIONS;

/** A tela de um endereço: a mais específica que bate (a sala antes do jornal, que começa igual). */
export function sectionFor(pathname: string): Section {
  const batem = SECTIONS.filter((section) => pathname === section.href || pathname.startsWith(`${section.href}/`));
  return batem.sort((x, y) => y.href.length - x.href.length)[0] ?? SECTIONS[0];
}
