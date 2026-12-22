import type { AlbumGenre } from "./catalog";

/**
 * A previsão do tempo da orelha do jornal: frases prontas pelo estilo do
 * disco do dia, que vão se alternando. `t` é a manchete da previsão; `d`, o
 * detalhe miúdo embaixo. Curtas, porque a orelha é estreita.
 */
export type Ceu = "sol" | "parcial" | "nuvem" | "chuva" | "garoa" | "tempestade" | "granizo" | "neblina" | "lua" | "vento";
/** `c`: o desenho do céu na orelha, combinando com a frase. */
export interface Previsao { t: string; d: string; c: Ceu }

export const PREVISAO: Record<AlbumGenre, Previsao[]> = {
  rock: [
    { t: "Ventos de guitarra", d: "Rajadas fortes no fim da tarde", c: "vento" },
    { t: "Chuva de distorção", d: "Amplificador no talo até o fim", c: "chuva" },
    { t: "Trovoada de bateria", d: "Pancadas isoladas na caixa", c: "tempestade" },
    { t: "Calor de palco", d: "Sensação térmica de estádio", c: "sol" },
  ],
  metal: [
    { t: "Tempestade de riffs", d: "Alerta laranja para o pescoço", c: "tempestade" },
    { t: "Trovoadas graves", d: "Afinação baixa em todo o estado", c: "tempestade" },
    { t: "Céu carregado", d: "Nuvens pesadas, sem trégua", c: "nuvem" },
    { t: "Granizo de bumbo", d: "Pedal duplo ao entardecer", c: "granizo" },
  ],
  pop: [
    { t: "Sol entre refrões", d: "Grudento como calor de verão", c: "parcial" },
    { t: "Céu de pista", d: "Brilho intenso, use óculos escuros", c: "sol" },
    { t: "Brisa de sintetizador", d: "Refrão a cada três minutos", c: "vento" },
    { t: "Tempo de rádio", d: "Chance alta de cantar junto", c: "sol" },
  ],
  rap: [
    { t: "Calor de asfalto", d: "Rima rápida, vento de concreto", c: "sol" },
    { t: "Neblina de esquina", d: "Batida seca a noite toda", c: "neblina" },
    { t: "Frente quente de rima", d: "Graves fortes na quebrada", c: "parcial" },
    { t: "Céu de quebrada", d: "Atenção máxima à letra", c: "nuvem" },
  ],
  eletronica: [
    { t: "Céu estroboscópico", d: "Pulsação constante até o amanhecer", c: "tempestade" },
    { t: "Corrente de sintetizador", d: "Ondas quadradas vindas do litoral", c: "vento" },
    { t: "Madrugada de pista", d: "Grave firme, sem previsão de pausa", c: "lua" },
    { t: "Garoa digital", d: "Bits esparsos com eco", c: "garoa" },
  ],
  brasil: [
    { t: "Sol de domingo", d: "Violão na varanda o dia todo", c: "sol" },
    { t: "Calor tropical", d: "Umidade de samba acima da média", c: "sol" },
    { t: "Céu de esquina", d: "Vento de serra e de mar", c: "parcial" },
    { t: "Chuva de verão", d: "Passa rápido e deixa saudade", c: "chuva" },
  ],
  jazz: [
    { t: "Noite enfumaçada", d: "Visibilidade baixa, swing alto", c: "neblina" },
    { t: "Garoa de piano", d: "Improviso a qualquer momento", c: "garoa" },
    { t: "Clima modal", d: "Escalas estáveis, sem pressa", c: "lua" },
    { t: "Brisa de metais", d: "Sopros de fracos a moderados", c: "vento" },
  ],
  soul: [
    { t: "Noite quente", d: "Groove úmido até de madrugada", c: "lua" },
    { t: "Céu de veludo", d: "Vozes em camadas sobre a cidade", c: "lua" },
    { t: "Calor de igreja", d: "Coro intenso no fim da tarde", c: "sol" },
    { t: "Brisa de baixo", d: "Linha grave, coração acelerado", c: "vento" },
  ],
  mundo: [
    { t: "Tempo de viagem", d: "Ventos de outros continentes", c: "vento" },
    { t: "Calor de praça", d: "Percussão em todos os bairros", c: "sol" },
    { t: "Céu aberto", d: "Fronteiras com tráfego livre", c: "sol" },
    { t: "Maré de tambores", d: "Ritmos chegando pelo porto", c: "chuva" },
  ],
  folk: [
    { t: "Garoa de violão", d: "Voz baixa, perto do ouvido", c: "garoa" },
    { t: "Céu de estrada", d: "Poeira leve e gaita no horizonte", c: "parcial" },
    { t: "Fim de tarde", d: "Confissões soprando do interior", c: "parcial" },
    { t: "Frio de lareira", d: "Melhor ouvir de cobertor", c: "nuvem" },
  ],
};

/** A escuta também entra no boletim: o disco inteiro na ordem abre o céu, as quebras trazem nuvem; o intervalo é só uma pausa no tempo. */
export function previsaoDoDia(genre: AlbumGenre, dayKey: string, estado: { naOrdem: boolean; quebras: number; intervalos?: number }): Previsao[] {
  const lista = PREVISAO[genre] ?? PREVISAO.rock;
  // cada dia começa por uma frase diferente
  const inicio = [...dayKey].reduce((soma, c) => soma + c.charCodeAt(0), 0) % lista.length;
  const frases = [...lista.slice(inicio), ...lista.slice(0, inicio)];
  if (estado.naOrdem) frases.unshift({ t: "Céu de brigadeiro", d: "Disco inteiro, na ordem, sem nuvem", c: "sol" });
  else if (estado.quebras) frases.unshift({ t: "Nublado com quebras", d: estado.quebras === 1 ? "Uma quebra no caminho" : `${estado.quebras} quebras no caminho`, c: "nuvem" });
  else if (estado.intervalos) frases.unshift({ t: "Tempo firme, com intervalos", d: "O disco espera quem volta", c: "parcial" });
  return frases;
}
