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

export const WEEKDAYS = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"];
export const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "segunda-feira, 7 de dezembro de 2026" */
export function longDate(dayKey: string): string {
  const date = new Date(`${dayKey}T12:00:00Z`);
  return `${WEEKDAYS[date.getUTCDay()]}, ${date.getUTCDate()} de ${MONTHS[date.getUTCMonth()]} de ${date.getUTCFullYear()}`;
}
