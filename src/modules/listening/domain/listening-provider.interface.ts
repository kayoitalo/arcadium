export interface ListenItem {
  rawArtistName: string;
  rawTrackName: string;
  rawAlbumName?: string;
  playedAtUtcSeconds: number;
  artistMbid?: string;
  recordingMbid?: string;
  releaseMbid?: string;
  /** Quanto dura a faixa, quando a fonte diz. */
  durationSec?: number;
}

export interface ListenPage {
  items: ListenItem[];
  page: number;
  totalPages: number;
  totalItems: number;
}

export interface FetchListensInput {
  username: string;
  page?: number;
  limit?: number;
  from?: number;
  to?: number;
}

export interface ListeningHistoryProvider {
  fetchListens(input: FetchListensInput): Promise<ListenPage>;
}
