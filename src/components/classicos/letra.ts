import { Newsreader } from "next/font/google";

/**
 * A letra de texto do jornal. O resto do app é uma família só (a Archivo);
 * o Clássico é jornal, e jornal se lê em serifa: a matéria, a linha fina,
 * as legendas e a crítica. Manchete, chapéu e placar continuam na Archivo.
 */
export const newsreader = Newsreader({
  subsets: ["latin", "latin-ext"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  display: "swap",
  variable: "--font-texto",
});
