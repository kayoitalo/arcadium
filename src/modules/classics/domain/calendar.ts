/**
 * O dia do Clássico no fuso da conta: a chave AAAA-MM-DD e o intervalo UTC
 * que ele ocupa. Vira às 4 da manhã, porque o disco que começa às 23h30 é do
 * dia em que começou. Antes do corte, virava à meia-noite: os dias daquela
 * época continuam com o intervalo deles, e o placar guardado não muda. A
 * véspera do corte emenda as duas regras e dura 28 horas.
 */
export const CORTE_DA_VIRADA = "2026-12-28";
const VIRADA_MS = 4 * 3_600_000;
const DAY_MS = 86_400_000;
const DEFAULT_ZONE = "America/Sao_Paulo";

function formatterFor(preferred: string | null | undefined) {
  const make = (zone: string) => new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" });
  try { return { timezone: preferred || DEFAULT_ZONE, format: make(preferred || DEFAULT_ZONE) }; } catch { return { timezone: DEFAULT_ZONE, format: make(DEFAULT_ZONE) }; }
}

export interface DayWindow { timezone: string; dayKey: string; start: Date; end: Date; year: number; month: number; day: number }

const CORTE = Date.parse(`${CORTE_DA_VIRADA}T00:00:00Z`);

/** As contas do dia num fuso: de que dia é uma hora, e quando um dia começa. Datas como meia-noite UTC. */
function relogio(preferred: string | null | undefined) {
  const { timezone, format } = formatterFor(preferred);
  const calendar = (value: number) => {
    const parts = Object.fromEntries(format.formatToParts(value).map((part) => [part.type, part.value]));
    return Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day));
  };
  // o primeiro instante da data local, mesmo em fuso que pula a meia-noite
  const boundary = (date: number) => {
    let lo = date - 2 * DAY_MS, hi = date + 2 * DAY_MS;
    while (lo < hi) { const middle = Math.floor((lo + hi) / 2); if (calendar(middle) < date) lo = middle + 1; else hi = middle; }
    return lo;
  };
  return {
    timezone,
    diaDe: (value: number) => { const civil = calendar(value); return civil >= CORTE ? calendar(value - VIRADA_MS) : civil; },
    inicio: (date: number) => new Date(boundary(date) + (date >= CORTE ? VIRADA_MS : 0)),
  };
}

export function dayWindow(now: Date, preferred?: string | null): DayWindow {
  const { timezone, diaDe, inicio } = relogio(preferred);
  const today = diaDe(now.getTime()), date = new Date(today);
  return { timezone, dayKey: date.toISOString().slice(0, 10), start: inicio(today), end: inicio(today + DAY_MS),
    year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** A chave AAAA-MM-DD de uma hora (segundos UTC) no fuso da conta, sem procurar onde o dia começa: pra muitas horas de uma vez. */
export function chaveDoDia(preferred?: string | null): (at: number) => string {
  const { diaDe } = relogio(preferred);
  return (at) => new Date(diaDe(at * 1000)).toISOString().slice(0, 10);
}

/** O intervalo UTC de qualquer dia já passado, pela chave. */
export function windowOf(dayKey: string, timezone: string): { start: Date; end: Date } {
  const date = Date.parse(`${dayKey}T00:00:00Z`), { inicio } = relogio(timezone);
  return { start: inicio(date), end: inicio(date + DAY_MS) };
}

/** Quantos dias entre duas chaves (b - a). */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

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
