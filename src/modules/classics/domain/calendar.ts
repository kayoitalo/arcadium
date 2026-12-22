/** O dia civil no fuso da conta: a chave AAAA-MM-DD e o intervalo UTC que ele ocupa. */
const DAY_MS = 86_400_000;
const DEFAULT_ZONE = "America/Sao_Paulo";

function formatterFor(preferred: string | null | undefined) {
  const make = (zone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
  try { return { timezone: preferred || DEFAULT_ZONE, format: make(preferred || DEFAULT_ZONE) }; } catch { return { timezone: DEFAULT_ZONE, format: make(DEFAULT_ZONE) }; }
}

export interface DayWindow { timezone: string; dayKey: string; start: Date; end: Date; year: number; month: number; day: number }

export function dayWindow(now: Date, preferred?: string | null): DayWindow {
  const { timezone, format } = formatterFor(preferred);
  const calendar = (value: number) => {
    const parts = Object.fromEntries(format.formatToParts(value).map((part) => [part.type, part.value]));
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  };
  // o primeiro instante da data local, mesmo em fuso que pula a meia-noite
  const boundary = (date: number) => {
    let lo = date - 2 * DAY_MS, hi = date + 2 * DAY_MS;
    while (lo < hi) { const middle = Math.floor((lo + hi) / 2); if (calendar(middle) < date) lo = middle + 1; else hi = middle; }
    return new Date(lo);
  };
  const today = calendar(now.getTime()), date = new Date(today);
  return { timezone, dayKey: date.toISOString().slice(0, 10), start: boundary(today), end: boundary(today + DAY_MS),
    year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** A chave AAAA-MM-DD de uma hora (segundos UTC) no fuso da conta, sem a busca da meia-noite: pra muitas horas de uma vez. */
export function chaveDoDia(preferred?: string | null): (at: number) => string {
  const { format } = formatterFor(preferred);
  return (at) => {
    const parts = Object.fromEntries(format.formatToParts(at * 1000).map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  };
}

/** O intervalo UTC de qualquer dia já passado, pela chave. */
export function windowOf(dayKey: string, timezone: string): { start: Date; end: Date } {
  const [y, m, d] = dayKey.split("-").map(Number);
  const noon = new Date(Date.UTC(y, m - 1, d, 12));
  const { start, end } = dayWindow(noon, timezone);
  return { start, end };
}

/** Quantos dias entre duas chaves (b - a). */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

/** Outro dia, `delta` dias depois (ou antes, negativo). */
export const shiftDay = (dayKey: string, delta: number) => new Date(Date.parse(`${dayKey}T12:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10);

/** O dia da semana de uma chave: 0 é domingo, 6 é sábado. */
export const diaDaSemana = (dayKey: string) => new Date(`${dayKey}T12:00:00Z`).getUTCDay();

/** A segunda-feira da semana desse dia; o domingo fecha a semana que passou. */
export const segundaDa = (dayKey: string) => shiftDay(dayKey, -((diaDaSemana(dayKey) + 6) % 7));

const WEEKDAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "segunda-feira, 7 de dezembro de 2026" */
export function longDate(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00Z`);
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
}

/** Um mês no formato AAAA-MM. */
export const isMonthKey = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** Um dia no formato AAAA-MM-DD. */
export const isDayKey = (value: string) => {
  if (!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(value)) return false;
  // a data tem que existir: 31 de fevereiro não vira 3 de março
  const date = new Date(`${value}T12:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};
