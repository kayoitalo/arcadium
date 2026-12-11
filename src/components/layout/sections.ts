/** As telas do app, na ordem em que aparecem na navegação, com o nome que o amigo daria. */
export interface Section {
  href: string;
  label: string;
  /**
   * "escuta": os teus números, que dividem uma entrada só na barra.
   * "conta": fica no canto, junto do Sair.
   */
  group?: "escuta" | "conta";
}

/** O nome da entrada que junta as telas de números. */
export const ESCUTA = "tua escuta";

export const SECTIONS: Section[] = [
  { href: "/overview", label: "conversa" },
  { href: "/classicos", label: "o clássico" },
  { href: "/discovery", label: "descobrir" },
  { href: "/taste-evolution", label: "o que mudou", group: "escuta" },
  { href: "/portrait", label: "teu retrato", group: "escuta" },
  { href: "/year", label: "teu ano", group: "escuta" },
  { href: "/history", label: "tudo que tocou", group: "escuta" },
  { href: "/settings", label: "ajustes", group: "conta" },
];

export function sectionFor(pathname: string): Section {
  return (
    SECTIONS.find((section) => pathname === section.href || pathname.startsWith(`${section.href}/`)) ??
    SECTIONS[0]
  );
}
