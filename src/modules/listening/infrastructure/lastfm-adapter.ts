import { z } from "zod";
import { isLastFmProRequired } from "@/lib/lastfm/pro-gate";
import {
  FetchListensInput,
  ListeningHistoryProvider,
  ListenPage,
} from "../domain/listening-provider.interface";

const lastfmTrackSchema = z.object({
  artist: z.object({
    "#text": z.string(),
    mbid: z.string().optional(),
  }),
  name: z.string(),
  album: z
    .object({
      "#text": z.string(),
      mbid: z.string().optional(),
    })
    .optional(),
  mbid: z.string().optional(),
  date: z
    .object({
      uts: z.string(),
      "#text": z.string(),
    })
    .optional(),
  "@attr": z
    .object({
      nowplaying: z.string().optional(),
    })
    .optional(),
});

const lastfmRecentTracksResponseSchema = z.object({
  recenttracks: z.object({
    track: z.array(lastfmTrackSchema).or(lastfmTrackSchema),
    "@attr": z.object({
      user: z.string(),
      page: z.string(),
      perPage: z.string(),
      totalPages: z.string(),
      total: z.string(),
    }),
  }),
});

/**
 * Desde 1º de dezembro de 2026 o Last.fm só responde `user.getRecentTracks`
 * se o dono da chave da API tiver Pro ativo: erro 33, às vezes com HTTP 403,
 * às vezes com 200 e o erro no corpo. Não é falha passageira, então não se
 * repete a chamada, e a mensagem que fica guardada é a que a pessoa entende.
 */
export { LASTFM_PRO_REQUIRED } from "@/lib/lastfm/pro-gate";

export class LastFmProRequiredError extends Error {
  readonly code = "LASTFM_PRO_REQUIRED";
  constructor() {
    super("O Last.fm passou a exigir assinatura Pro de quem é dono da chave da API pra ler o histórico (desde 1º de dezembro de 2026). Enquanto isso, não chega audição nova.");
    this.name = "LastFmProRequiredError";
  }
}

/** Erro que o Last.fm deu de propósito (chave, usuário, permissão): repetir dá o mesmo erro. */
export class LastFmApiError extends Error {
  constructor(readonly status: number, readonly lastfmCode: number | null, detail: string) {
    super(`Last.fm API error (${status}${lastfmCode === null ? "" : `, ${lastfmCode}`}): ${detail}`);
    this.name = "LastFmApiError";
  }
}

/** O erro do corpo da resposta, quando o Last.fm manda um: `{ "error": 33, "message": "…" }`. */
function lastFmFailure(status: number, body: unknown, raw: string): Error | null {
  const error = body && typeof body === "object" ? (body as { error?: unknown; message?: unknown }) : null;
  const code = typeof error?.error === "number" ? error.error : null;
  const message = typeof error?.message === "string" ? error.message : "";
  if (isLastFmProRequired(status, body, raw)) return new LastFmProRequiredError();
  if (code !== null) return new LastFmApiError(status, code, message || raw.slice(0, 200));
  return null;
}

export class LastFmHistoryProvider implements ListeningHistoryProvider {
  private apiKey: string;
  private userAgent: string;
  private baseUrl = "https://ws.audioscrobbler.com/2.0/";

  constructor(apiKey?: string, userAgent?: string) {
    this.apiKey = apiKey || process.env.LASTFM_API_KEY || "";
    this.userAgent = userAgent || process.env.LASTFM_USER_AGENT || "Arcadium/0.1";
  }

  async fetchListens(input: FetchListensInput): Promise<ListenPage> {
    if (!this.apiKey) {
      throw new Error("Last.fm API key is missing. Set LASTFM_API_KEY in environment.");
    }

    const params = new URLSearchParams({
      method: "user.getrecenttracks",
      user: input.username,
      api_key: this.apiKey,
      format: "json",
      page: (input.page || 1).toString(),
      limit: (input.limit || 200).toString(),
    });

    if (input.from) {
      params.append("from", input.from.toString());
    }
    if (input.to) {
      params.append("to", input.to.toString());
    }

    const url = `${this.baseUrl}?${params.toString()}`;
    const maxRetries = 4;
    let attempt = 0;
    let response: Response | null = null;

    while (attempt < maxRetries) {
      attempt++;
      try {
        // cada tentativa tem prazo, como no ListenBrainz: um Last.fm mudo não segura a rota até ela cair
        response = await fetch(url, {
          headers: {
            "User-Agent": this.userAgent,
          },
          signal: AbortSignal.timeout(20_000),
        });

        if (response.ok) {
          break;
        }

        if (response.status >= 500 || response.status === 429) {
          const backoffMs = Math.pow(2, attempt) * 1000 + Math.random() * 500;
          console.warn(
            `⚠️ Last.fm HTTP ${response.status} on attempt ${attempt}/${maxRetries}. Retrying in ${Math.round(backoffMs)}ms...`
          );
          await new Promise((res) => setTimeout(res, backoffMs));
          continue;
        }

        const errorText = await response.text();
        let errorBody: unknown = null;
        try { errorBody = JSON.parse(errorText); } catch { /* corpo que não é JSON */ }
        throw lastFmFailure(response.status, errorBody, errorText) ?? new LastFmApiError(response.status, null, errorText.slice(0, 200));
      } catch (err: any) {
        // erro de propósito do Last.fm (4xx, Pro, chave): repetir dá o mesmo erro e atrasa o cron
        if (err instanceof LastFmProRequiredError || err instanceof LastFmApiError || attempt >= maxRetries) {
          throw err;
        }
        const backoffMs = Math.pow(2, attempt) * 1000;
        console.warn(`⚠️ Fetch network error on attempt ${attempt}/${maxRetries}: ${err.message}. Retrying...`);
        await new Promise((res) => setTimeout(res, backoffMs));
      }
    }

    if (!response || !response.ok) {
      throw new Error(`Failed to fetch from Last.fm after ${maxRetries} attempts.`);
    }

    const rawData = await response.json();
    // o Last.fm às vezes responde 200 com o erro no corpo (o Pro obrigatório inclusive)
    const failure = lastFmFailure(response.status ?? 200, rawData, "");
    if (failure) throw failure;
    const parsed = lastfmRecentTracksResponseSchema.safeParse(rawData);

    if (!parsed.success) {
      console.error("Last.fm response parsing error:", parsed.error);
      throw new Error("Invalid response payload received from Last.fm API");
    }

    const recentTracks = parsed.data.recenttracks;
    const rawTrackList = Array.isArray(recentTracks.track)
      ? recentTracks.track
      : [recentTracks.track];

    const items = rawTrackList
      .filter((t) => !t["@attr"]?.nowplaying && t.date?.uts)
      .map((t) => ({
        rawArtistName: t.artist["#text"],
        rawTrackName: t.name,
        rawAlbumName: t.album?.["#text"] || undefined,
        playedAtUtcSeconds: parseInt(t.date!.uts, 10),
        artistMbid: t.artist.mbid || undefined,
        recordingMbid: t.mbid || undefined,
        releaseMbid: t.album?.mbid || undefined,
      }));

    const attr = recentTracks["@attr"];
    return {
      items,
      page: parseInt(attr.page, 10),
      totalPages: parseInt(attr.totalPages, 10),
      totalItems: parseInt(attr.total, 10),
    };
  }
}
