import { api, post, type WatchlistEntry } from "../../../shared/services/api";

export const listWatchlist = (active: boolean | null, signal?: AbortSignal) =>
  api<WatchlistEntry[]>(
    `/watchlist${active == null ? "" : `?active=${active}`}`,
    { signal },
  );
export const addWatchlist = (body: {
  kind: string;
  value: string;
  reason: string;
  expiresAt: string | null;
}) => post<WatchlistEntry>("/watchlist", body);
export const revokeWatchlist = (id: string, reason: string) =>
  post<WatchlistEntry>(`/watchlist/${id}/revoke`, { reason });
