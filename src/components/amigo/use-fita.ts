"use client";

import { useCallback, useEffect, useState } from "react";
import { coverProxyUrl } from "@/lib/cover";
import { deadline } from "@/lib/http/deadline";
import { privateFetch } from "@/lib/http/private-fetch";
import { cleanTitle } from "@/lib/music/track-title";
import type { HistoryNotices } from "@/modules/listening/application/history-notices";
import type { Folha } from "./aviso";

const MONTHS = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const time = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });

interface HistoryPage {
  events: Array<{ id: string; playedAt: string; rawArtistName: string; rawTrackName: string; rawAlbumName: string | null; coverUrl: string | null }>;
  totalItems: number;
  since: string | null;
  /** Só pro dono, e só quando a tela pede. */
  notices?: HistoryNotices | null;
}

/**
 * O dia de hoje, só com o que tocou nas últimas 24 horas (a mesma janela
 * da leitura "de ontem pra cá"), a última audição e as capas desse tempo.
 */
export interface Dia {
  /** "sexta, 20 de novembro" */
  date: string;
  plays: number;
  /** Bateu no limite da página: são pelo menos essas. */
  atLeast: boolean;
  last: {
    track: string; artist: string; time: string;
    /** "hoje", "ontem", o dia da semana até 6 dias atrás; depois disso, a data ("29 de outubro", com o ano se for outro). */
    day: string;
  } | null;
  capas: Folha[];
  /** Tocou música que o histórico ainda não recebeu. */
  late: boolean;
  /** O dia em que a ligação com o Spotify vence ("14 de junho"), quando falta pouco. */
  spotifyEnds: string | null;
}

const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "long" });
const dayMonth = new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "long" });

/** O dia de hoje sem o histórico ainda: só a data, que já se sabe. */
export function dateOf(now = new Date()): string {
  return `${weekday.format(now).replace(/-feira$/, "")}, ${dayMonth.format(now)}`;
}

export function diaFrom(page: HistoryPage, now = new Date(), limit = 100): Dia {
  const since = new Date(now.getTime() - 86_400_000);
  const recent = page.events.filter((event) => new Date(event.playedAt) >= since);
  // sem nada de ontem pra cá, a fita mostra o que tocou por último
  const { fita } = fitaFrom({ ...page, events: recent.length > 0 ? recent : page.events }, 14);
  const first = page.events[0];
  const lastAt = first ? new Date(first.playedAt) : null;
  const dayOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const daysAgo = lastAt ? Math.round((dayOf(now) - dayOf(lastAt)) / 86_400_000) : 0;
  return {
    date: dateOf(now),
    plays: recent.length,
    atLeast: recent.length >= limit,
    last: first && lastAt ? {
      track: cleanTitle(first.rawTrackName), artist: first.rawArtistName, time: time.format(lastAt),
      // o dia da semana só enquanto não se repete: com 7 dias, "domingo" num domingo pareceria hoje
      day: daysAgo <= 0 ? "hoje" : daysAgo === 1 ? "ontem" : daysAgo <= 6 ? weekday.format(lastAt).replace(/-feira$/, "")
        : lastAt.getFullYear() === now.getFullYear() ? dayMonth.format(lastAt) : `${dayMonth.format(lastAt)} de ${lastAt.getFullYear()}`,
    } : null,
    capas: fita,
    late: page.notices?.late ?? false,
    spotifyEnds: page.notices?.spotifyEnds ? dayMonth.format(new Date(page.notices.spotifyEnds)) : null,
  };
}

/** As últimas capas que tocaram, um disco por vez, e quantas audições ele está lendo: o que mostrar enquanto espera. */
export function fitaFrom(page: HistoryPage, limit = 10): { fita: Folha[]; later: string | null } {
  const seen = new Set<string>();
  const fita: Folha[] = [];
  for (const event of page.events) {
    const url = event.coverUrl ? coverProxyUrl(event.coverUrl) : null;
    const album = `${event.rawArtistName}|${event.rawAlbumName ?? event.rawTrackName}`;
    if (!url || seen.has(album)) continue;
    seen.add(album);
    fita.push({ key: event.id, coverUrl: url, caption: `${cleanTitle(event.rawTrackName)} · ${event.rawArtistName} · ${time.format(new Date(event.playedAt))}` });
    if (fita.length >= limit) break;
  }
  const since = page.since ? new Date(page.since) : null;
  const later = page.totalItems > 0 && since && !Number.isNaN(since.getTime())
    ? `São ${page.totalItems.toLocaleString("pt-BR")} audições desde ${MONTHS[since.getMonth()]} de ${since.getFullYear()}. Tô no meio.`
    : null;
  return { fita, later };
}

/**
 * O histórico recente chega em um segundo; a conversa pode levar dez. Ele
 * busca uma vez, e a espera mostra o que já sabe: a fita e a conta real.
 */
/** O histórico recente responde em um segundo; passado disso, algo travou no caminho. */
const HISTORY_MS = 20_000;

interface FitaState { fita: Folha[]; later: string | null; dia: Dia | null; settled: boolean; failed: boolean }

export function useFita(enabled = true): FitaState & { retry: () => void } {
  const [value, setValue] = useState<FitaState>({ fita: [], later: null, dia: null, settled: false, failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    // sem prazo, uma resposta que trava deixaria o cabeçalho esperando pra sempre
    const limit = deadline(controller.signal, HISTORY_MS);
    const fail = () => { if (!controller.signal.aborted) setValue((current) => ({ ...current, settled: true, failed: true })); };
    privateFetch("/api/history?limit=100&avisos=1", { signal: limit.signal, cache: "no-store" })
      .then((response) => (response.ok ? (response.json() as Promise<HistoryPage>) : null))
      .then((page) => {
        limit.done();
        if (!page) fail();
        else if (!controller.signal.aborted) setValue({ ...fitaFrom(page), dia: diaFrom(page), settled: true, failed: false });
      })
      .catch(() => { limit.done(); fail(); });
    return () => { controller.abort(); limit.done(); };
  }, [enabled, attempt]);
  const retry = useCallback(() => {
    setValue((current) => ({ ...current, settled: false, failed: false }));
    setAttempt((current) => current + 1);
  }, []);
  return { ...value, retry };
}
