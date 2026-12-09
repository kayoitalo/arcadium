import type { AlbumGenre } from "./catalog";

/**
 * A previsão do tempo da orelha do jornal: frases prontas pelo estilo do
 * disco do dia, que vão se alternando. `t` é a manchete da previsão; `d`, o
 * detalhe miúdo embaixo. Curtas, porque a orelha é estreita.
 */
export interface Previsao { t: string; d: string }

export const PREVISAO: Record<AlbumGenre, Previsao[]> = {
  rock: [
    { t: "Ventos de guitarra", d: "Rajadas de distorção à tarde" },
    { t: "Céu elétrico", d: "Amplificador no talo até o fim" },
    { t: "Trovoada de bateria", d: "Pancadas isoladas na caixa" },
    { t: "Calor de palco", d: "Sensação térmica de estádio" },
  ],
  metal: [
    { t: "Tempestade de riffs", d: "Alerta laranja para o pescoço" },
    { t: "Trovoadas graves", d: "Afinação baixa em todo o estado" },
    { t: "Céu carregado", d: "Nuvens pesadas, sem trégua" },
    { t: "Granizo de bumbo", d: "Pedal duplo ao entardecer" },
  ],
  pop: [
    { t: "Sol entre refrões", d: "Grudento como calor de verão" },
    { t: "Céu de pista", d: "Brilho intenso, use óculos escuros" },
    { t: "Brisa de sintetizador", d: "Refrão a cada três minutos" },
    { t: "Tempo de rádio", d: "Chance alta de cantar junto" },
  ],
  rap: [
    { t: "Calor de asfalto", d: "Rima rápida, vento de concreto" },
    { t: "Neblina de esquina", d: "Batida seca a noite toda" },
    { t: "Frente quente de rima", d: "Graves fortes na quebrada" },
    { t: "Céu de quebrada", d: "Atenção máxima à letra" },
  ],
  eletronica: [
    { t: "Céu estroboscópico", d: "Pulsação constante até o amanhecer" },
    { t: "Corrente de sintetizador", d: "Ondas quadradas vindas do litoral" },
    { t: "Madrugada de pista", d: "Grave firme, sem previsão de pausa" },
    { t: "Garoa digital", d: "Bits esparsos com eco" },
  ],
  brasil: [
    { t: "Sol de domingo", d: "Violão na varanda o dia todo" },
    { t: "Calor tropical", d: "Umidade de samba acima da média" },
    { t: "Céu de esquina", d: "Vento de serra e de mar" },
    { t: "Chuva de verão", d: "Passa rápido e deixa saudade" },
  ],
  jazz: [
    { t: "Noite enfumaçada", d: "Visibilidade baixa, swing alto" },
    { t: "Garoa de piano", d: "Improviso a qualquer momento" },
    { t: "Clima modal", d: "Escalas estáveis, sem pressa" },
    { t: "Brisa de metais", d: "Sopros de fracos a moderados" },
  ],
  soul: [
    { t: "Noite quente", d: "Groove úmido até de madrugada" },
    { t: "Céu de veludo", d: "Vozes em camadas sobre a cidade" },
    { t: "Calor de igreja", d: "Coro intenso no fim da tarde" },
    { t: "Brisa de baixo", d: "Linha grave, coração acelerado" },
  ],
  mundo: [
    { t: "Tempo de viagem", d: "Ventos de outros continentes" },
    { t: "Calor de praça", d: "Percussão em todos os bairros" },
    { t: "Céu aberto", d: "Fronteiras com tráfego livre" },
    { t: "Maré de tambores", d: "Ritmos chegando pelo porto" },
  ],
  folk: [
    { t: "Garoa de violão", d: "Voz baixa, perto do ouvido" },
    { t: "Céu de estrada", d: "Poeira leve e gaita no horizonte" },
    { t: "Fim de tarde", d: "Confissões soprando do interior" },
    { t: "Frio de lareira", d: "Melhor ouvir de cobertor" },
  ],
};

/** A escuta também entra no boletim: a tacada abre o céu, as quebras trazem nuvem. */
export function previsaoDoDia(genre: AlbumGenre, dayKey: string, estado: { tacada: boolean; quebras: number }): { frases: Previsao[]; nuvem: boolean } {
  const lista = PREVISAO[genre] ?? PREVISAO.rock;
  // cada dia começa por uma frase diferente
  const inicio = [...dayKey].reduce((soma, c) => soma + c.charCodeAt(0), 0) % lista.length;
  const frases = [...lista.slice(inicio), ...lista.slice(0, inicio)];
  if (estado.tacada) frases.unshift({ t: "Céu de brigadeiro", d: "Tacada confirmada pela meteorologia" });
  else if (estado.quebras) frases.unshift({ t: "Nublado com quebras", d: estado.quebras === 1 ? "Uma quebra no caminho" : `${estado.quebras} quebras no caminho` });
  return { frases, nuvem: !estado.tacada && estado.quebras > 0 };
}
