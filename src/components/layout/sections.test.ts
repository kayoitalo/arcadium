import { describe, expect, it } from "vitest";
import { GRUPOS, SECTIONS, sectionFor } from "./sections";

describe("as telas", () => {
  it("a sala e a estante são do clássico, e cada endereço acha a tela mais específica", () => {
    expect(sectionFor("/classicos")).toMatchObject({ href: "/classicos", group: "classico" });
    expect(sectionFor("/classicos/sala")).toMatchObject({ href: "/classicos/sala", group: "classico" });
    expect(sectionFor("/classicos/estante")).toMatchObject({ href: "/classicos/estante", group: "classico" });
    expect(sectionFor("/history")).toMatchObject({ group: "escuta" });
    expect(sectionFor("/nada")).toBe(SECTIONS[0]);
  });
  it("cada grupo da barra tem nome e telas", () => {
    for (const grupo of Object.keys(GRUPOS)) expect(SECTIONS.some((section) => section.group === grupo)).toBe(true);
  });
});
