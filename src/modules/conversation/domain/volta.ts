import type { VoltaRecente } from "@/modules/classics/application/escuta";
import type { ConversationMoment } from "./conversation.types";
import { formatDay } from "./matching";

/** Quantas faixas a prova lista: a maioria dos discos cabe inteira. */
const LINHAS = 12;

/** "uma vez", "3 vezes". */
const vezes = (n: number) => (n === 1 ? "uma vez" : `${n} vezes`);

/**
 * A fala da volta, escrita aqui e não pela IA: ela conta a nota e a favorita do
 * leitor, e isso não sai do app. Só diz o que o histórico mostra.
 */
export function momentoDaVolta(volta: VoltaRecente, window: string, previewUrl: string | null): ConversationMoment {
  // o ano só entra quando não é o da volta
  const diaCurto = (chave: string) => {
    const comAno = formatDay(new Date(`${chave}T12:00:00Z`), "UTC");
    return chave.startsWith(String(volta.ultima.getUTCFullYear())) ? comAno.replace(/ \d{4}$/, "") : comAno;
  };
  const dia = diaCurto(volta.saiuEm);
  const [top] = volta.tracks;
  const favorita = volta.tracks.find((row) => volta.favoritas.includes(row.track));
  const headline = volta.inteiro ? `Você ouviu ${volta.title} inteiro de novo.`
    : volta.dias > 1 ? `Em ${volta.dias} dias diferentes, você voltou pra ${volta.title}.`
    : `Você voltou pra ${volta.title}.`;
  const narrative = `No dia ${dia} quem escolheu foi o Clássico. Dessa vez foi você.`;
  const insight = favorita ? `Tua favorita, ${favorita.track}, tocou ${vezes(favorita.plays)}.`
    : volta.nota ? `Você deu ${volta.nota === 1 ? "1 estrela" : `${volta.nota} estrelas`} pra ele${volta.nota <= 2 ? ". E voltou mesmo assim." : "."}`
    : top.plays > 1 ? `A que mais tocou foi ${top.track}: ${vezes(top.plays)}.`
    : volta.inteiro ? `As ${volta.total} faixas.` : `Foram ${volta.faixas} das ${volta.total} faixas.`;
  // a favorita entra sempre; o resto, pelas mais ouvidas
  const listadas = [...volta.tracks].sort((a, b) => Number(b === favorita) - Number(a === favorita)).slice(0, LINHAS).sort((a, b) => a.i - b.i);
  return {
    key: `volta:${volta.albumKey}:${volta.dias}:${volta.audicoes}`, period: "7d", window, headline, narrative, insight, closing: null,
    evidence: {
      kind: "volta", lastAt: volta.ultima.toISOString(), album: volta.title, artist: volta.artist, saiuEm: dia, dias: volta.dias, inteiro: volta.inteiro,
      faixas: volta.faixas, total: volta.total, nota: volta.nota,
      espera: Math.round((Date.parse(volta.porDia[0].dia) - Date.parse(volta.saiuEm)) / 86_400_000),
      voltas: volta.porDia.map(({ dia: chave, faixas }) => ({ dia: diaCurto(chave), faixas: faixas.length })),
      tracks: listadas.map((row) => ({ track: row.track, voltas: volta.porDia.flatMap(({ faixas }, k) => (faixas.includes(row.i) ? [k] : [])), favorita: row === favorita })),
      cover: { url: volta.artworkUrl, title: volta.title, artist: volta.artist }, previewUrl, previewTrack: previewUrl ? top.track : null,
    },
  };
}
