import { z } from "zod";
import type {
  FetchListensInput,
  ListeningHistoryProvider,
  ListenItem,
  ListenPage,
} from "../domain/listening-provider.interface";

/*
 * O histórico pelo ListenBrainz. Desde 1º de dezembro de 2026 o Last.fm só
 * entrega o histórico a quem tem Pro; o ListenBrainz é aberto e recebe as
 * audições do Spotify sozinho, quando a pessoa liga o Spotify lá.
 *
 * A API pagina por horário, não por página: pede as mais recentes e vai
 * voltando com `max_ts` até passar de `from`. Tudo volta numa página só
 * pro sync, que já sabe guardar e deduplicar.
 */

const BASE_URL = "https://api.listenbrainz.org/1";
/** O máximo que a API devolve por chamada. */
const PER_REQUEST = 1000;
/** Teto de chamadas por sync: 20 mil audições. Primeira busca sem `from` não varre a vida inteira. */
const MAX_REQUESTS = 20;

const listenSchema = z.object({
  listened_at: z.number(),
  track_metadata: z.object({
    artist_name: z.string(),
    track_name: z.string(),
    release_name: z.string().nullish(),
    additional_info: z
      .object({
        artist_names: z.array(z.string()).nullish(),
        recording_mbid: z.string().nullish(),
        release_mbid: z.string().nullish(),
        artist_mbids: z.array(z.string()).nullish(),
        duration_ms: z.number().nullish().catch(null),
        duration: z.number().nullish().catch(null),
      })
      .passthrough()
      .nullish(),
    mbid_mapping: z
      .object({
        recording_mbid: z.string().nullish(),
        release_mbid: z.string().nullish(),
        artists: z.array(z.object({ artist_credit_name: z.string(), artist_mbid: z.string().nullish() })).nullish(),
      })
      .passthrough()
      .nullish(),
  }),
});

const listensResponseSchema = z.object({
  payload: z.object({ count: z.number(), listens: z.array(listenSchema) }),
});

type Listen = z.infer<typeof listenSchema>;

/**
 * O sufixo de remaster no formato do histórico. O que veio do Last.fm (pelo
 * Spotify) guarda "Go Your Own Way - 2004 Remaster"; o ListenBrainz entrega
 * "Sabbath Bloody Sabbath (2009 Remaster)". Sem converter, a mesma faixa
 * viraria duas nas contas. Só o remaster muda: "(Live)" e "(feat. …)" ficam.
 */
export function historyStyleTitle(title: string): string {
  return title.replace(/\s*\(((?:\d{4}\s+)?remaster(?:ed)?(?:\s+(?:\d{4}|version|edition))*)\)\s*$/i, " - $1");
}

/**
 * Uma audição no formato que o sync guarda. O artista é o principal, não o
 * crédito inteiro: o histórico que veio do Last.fm (pelo Spotify) guarda
 * "Justice", com os convidados no título da faixa. Guardar "Toquinho,
 * Vinícius de Moraes" partiria o Toquinho em dois artistas nas contas.
 */
export function toListenItem(listen: Listen): ListenItem {
  const meta = listen.track_metadata;
  const extra = meta.additional_info ?? {};
  const mapping = meta.mbid_mapping ?? {};
  const credited = mapping.artists ?? [];
  const primary = extra.artist_names?.[0]?.trim() || credited[0]?.artist_credit_name?.trim() || meta.artist_name;
  // o MBID só vai junto quando é desse artista principal: com o crédito inteiro, seria o de outro
  const primaryMbid = credited.find((artist) => artist.artist_credit_name.trim().toLowerCase() === primary.toLowerCase())?.artist_mbid
    ?? (credited.length === 0 && extra.artist_mbids?.length === 1 ? extra.artist_mbids[0] : undefined);
  const durationSec = extra.duration_ms ? Math.round(extra.duration_ms / 1000) : extra.duration ?? undefined;
  return {
    rawArtistName: primary,
    rawTrackName: historyStyleTitle(meta.track_name),
    rawAlbumName: meta.release_name?.trim() || undefined,
    playedAtUtcSeconds: listen.listened_at,
    artistMbid: primaryMbid ?? undefined,
    recordingMbid: mapping.recording_mbid ?? extra.recording_mbid ?? undefined,
    releaseMbid: mapping.release_mbid ?? extra.release_mbid ?? undefined,
    ...(durationSec && durationSec > 0 ? { durationSec } : {}),
  };
}

export class ListenBrainzError extends Error {
  constructor(readonly status: number, detail: string) {
    super(`ListenBrainz respondeu ${status}: ${detail}`);
    this.name = "ListenBrainzError";
  }
}

export class ListenBrainzHistoryProvider implements ListeningHistoryProvider {
  private userAgent: string;
  private token: string;

  constructor(options: { userAgent?: string; token?: string } = {}) {
    this.userAgent = options.userAgent ?? process.env.LISTENBRAINZ_USER_AGENT ?? "Arcadium/0.1 (https://github.com/kayoitalo/arcadium)";
    // só precisa de token quem deixou as audições privadas
    this.token = options.token ?? process.env.LISTENBRAINZ_TOKEN ?? "";
  }

  async fetchListens(input: FetchListensInput): Promise<ListenPage> {
    // tudo vem na primeira página; o sync não pede a segunda, mas se pedir, não há
    if ((input.page ?? 1) > 1) return { items: [], page: input.page ?? 1, totalPages: 1, totalItems: 0 };

    const items: ListenItem[] = [];
    let before = input.to;
    for (let request = 0; request < MAX_REQUESTS; request += 1) {
      const listens = await this.page(input.username, before);
      if (listens.length === 0) break;
      for (const listen of listens) {
        if (input.from !== undefined && listen.listened_at <= input.from) continue;
        items.push(toListenItem(listen));
      }
      const oldest = Math.min(...listens.map((listen) => listen.listened_at));
      // chegou antes do `from`, ou acabou o histórico
      if ((input.from !== undefined && oldest <= input.from) || listens.length < PER_REQUEST) break;
      before = oldest;
    }
    return { items, page: 1, totalPages: 1, totalItems: items.length };
  }

  private async page(username: string, maxTs?: number): Promise<Listen[]> {
    const params = new URLSearchParams({ count: String(PER_REQUEST) });
    if (maxTs !== undefined) params.set("max_ts", String(maxTs));
    const url = `${BASE_URL}/user/${encodeURIComponent(username)}/listens?${params}`;
    const headers: Record<string, string> = { "User-Agent": this.userAgent, Accept: "application/json" };
    if (this.token) headers.Authorization = `Token ${this.token}`;

    for (let attempt = 1; ; attempt += 1) {
      const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
      if (response.ok) {
        const parsed = listensResponseSchema.safeParse(await response.json());
        if (!parsed.success) throw new ListenBrainzError(response.status, "resposta num formato inesperado");
        return parsed.data.payload.listens;
      }
      // só limite de taxa e pane deles valem nova tentativa; usuário errado não muda
      const retryable = response.status === 429 || response.status >= 500;
      if (!retryable || attempt >= 3) {
        const detail = (await response.text().catch(() => "")).slice(0, 200);
        throw new ListenBrainzError(response.status, response.status === 404 ? `usuário "${username}" não encontrado` : detail);
      }
      const reset = Number(response.headers.get("X-RateLimit-Reset-In"));
      await new Promise((resolve) => setTimeout(resolve, Number.isFinite(reset) && reset > 0 ? Math.min(reset, 10) * 1000 : 1000 * attempt));
    }
  }
}
