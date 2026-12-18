/*
 * Como uma sessão de descoberta sai do banco pra tela: a forma do resultado,
 * os ajustes que a criaram e os campos JSON lidos com cuidado.
 */
import type { Prisma } from "@prisma/client";
import { readDiscoveryContext, type DiscoveryContext } from "../domain/discovery-intent";
import type { TrackPreview } from "../domain/preview-provider.interface";
import { compatiblePreviewIdentity } from "../domain/preview-identity";
import { effectiveFeedback } from "../domain/feedback";
import { MODE_DIALS, type RecommendationContext, type RecommendationEvidence, type RecommendationMode } from "../domain/recommendation.types";

/** Um campo JSON lido do banco: objeto solto, cada leitor valida o que usa. */
type JsonRecord = Record<string, unknown>;

type SessionItemRow = Prisma.RecommendationItemGetPayload<{ include: { feedback: true } }>;

export function toSessionResult(session: {
  id: string;
  mode: string;
  context: string | null;
  algorithmVersion: string;
  currentRank?: number | null;
  profilePeriod?: string;
  discoveryContext?: unknown;
  items: SessionItemRow[];
}): SessionResult {
  const discovery = readDiscoveryContext(session.discoveryContext);
  return {
    sessionId: session.id,
    mode: session.mode as RecommendationMode,
    context: session.context,
    algorithmVersion: session.algorithmVersion,
    currentRank: session.currentRank ?? session.items.find((item) => item.status === "PENDING")?.rank ?? session.items.length + 1,
    settings: sessionSettings(session.profilePeriod, session.mode, session.context, session.discoveryContext),
    coverage: discovery?.coverage ?? null,
    journey: discovery ? {
      ...discovery.journey,
      rootSessionId: discovery.journey.rootSessionId ?? session.id,
    } : null,
    items: session.items.map((item) => {
      const components = item.scoreComponents as JsonRecord | null;
      const previewIdentity = compatiblePreviewIdentity(components?.previewIdentity,
        { artistName: item.artistName, trackName: item.trackName });
      const rawEvidence = components?.evidence;
      const evidence: RecommendationEvidence[] = Array.isArray(rawEvidence)
        ? rawEvidence.filter((entry) => entry && typeof entry.kind === "string" && typeof entry.source === "string") : [];
      return {
      id: item.id,
      artistName: item.artistName,
      trackName: item.trackName,
      albumName: item.albumName,
      genre: item.genre,
      score: item.score,
      noveltyScore: item.noveltyScore,
      scoreComponents: item.scoreComponents,
      rank: item.rank,
      status: item.status,
      feedback: effectiveFeedback(item.feedback ?? []),
      reason: item.reason,
      evidence,
      isRevisit: components?.isRevisit === true,
      sourceUrl: evidence.some((entry) => entry.source === "lastfm")
        ? `https://www.last.fm/music/${encodeURIComponent(item.artistName)}/_/${encodeURIComponent(item.trackName)}` : null,
      coverUrl: item.coverUrl ?? null,
      previewIdentity,
      previewUrl: previewIdentity ? item.previewUrl ?? null : null,
      appleMusicUrl: previewIdentity ? item.appleMusicUrl ?? null : null,
      position: readPosition(components?.position),
      };
    }),
  };
}

/** O ponto da sugestão no mapa (proximidade × fama), quando a sessão o guardou. */
function readPosition(value: unknown): { proximity: number; fame: number } | null {
  if (!value || typeof value !== "object") return null;
  const { proximity, fame } = value as JsonRecord;
  return typeof proximity === "number" && typeof fame === "number" ? { proximity, fame } : null;
}

export function sessionSettings(profilePeriod: string | undefined, mode: string, context: string | null, discoveryContext?: unknown) {
  const [period = "30d", proximity, fame] = (profilePeriod ?? "30d").split(":");
  const discovery = readDiscoveryContext(discoveryContext);
  return { period, mode: mode as RecommendationMode, context: (context ?? "GENERAL") as RecommendationContext,
    intent: discovery?.intent ?? null,
    destination: discovery?.destination,
    restrictions: discovery?.restrictions,
    dials: proximity != null && fame != null ? { proximity: Number(proximity), fame: Number(fame) } : MODE_DIALS[mode as RecommendationMode] };
}

export const sessionInclude = (userId: string) => ({ items: { orderBy: { rank: "asc" as const },
  include: { feedback: { where: { userId }, orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }] } } } });

export interface SessionResult {
  sessionId: string;
  mode: RecommendationMode;
  context: string | null;
  algorithmVersion: string;
  currentRank: number;
  settings: ReturnType<typeof sessionSettings>;
  coverage?: DiscoveryContext["coverage"] | null;
  journey: (DiscoveryContext["journey"] & { rootSessionId: string }) | null;
  items: Array<{
    id: string;
    artistName: string;
    trackName: string;
    albumName: string | null;
    genre: string | null;
    score: number;
    noveltyScore: number | null;
    scoreComponents: Prisma.JsonValue;
    rank: number;
    status: string;
    feedback: ReturnType<typeof effectiveFeedback>;
    reason: string | null;
    evidence: RecommendationEvidence[];
    isRevisit: boolean;
    sourceUrl: string | null;
    coverUrl: string | null;
    previewUrl: string | null;
    previewIdentity: TrackPreview["identity"] | null;
    appleMusicUrl: string | null;
    position: { proximity: number; fame: number } | null;
  }>;
}
