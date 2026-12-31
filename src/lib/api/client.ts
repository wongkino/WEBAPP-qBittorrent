import { ApiError, toErrorCode } from "@/lib/api/errors";
import type { RssFeed, Torrent } from "@/lib/core/types";

/** Slightly longer than the server's own qBittorrent limit, so its error arrives first. */
const REQUEST_TIMEOUT_MS = 20_000;

async function responseError(res: Response): Promise<ApiError> {
  const data = (await res.json().catch(() => null)) as {
    error?: string;
    code?: string;
  } | null;
  return new ApiError(
    data?.error || `Request failed (${res.status})`,
    toErrorCode(data?.code)
  );
}

let onUnauthorized: (() => void) | null = null;

/** Called when `/api/qb/*` returns 401 so the shell can show the login screen. */
export function setUnauthorizedHandler(handler: (() => void) | null) {
  onUnauthorized = handler;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { "Content-Type": "application/json", ...init?.headers },
      cache: "no-store",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (err) {
    const timedOut = err instanceof Error && err.name === "TimeoutError";
    throw new ApiError(
      timedOut ? "Request timed out" : "Network request failed",
      timedOut ? "timeout" : "network"
    );
  }
  if (!res.ok) {
    if (res.status === 401) onUnauthorized?.();
    throw await responseError(res);
  }
  return res.json() as Promise<T>;
}

function postJson(path: string, body: Record<string, unknown>) {
  return api<void>(path, { method: "POST", body: JSON.stringify(body) });
}

export function fetchTorrents() {
  return api<{ torrents: Torrent[] }>("/api/qb/torrents");
}

/** Torrents + categories in one HTTP request (boot / full refresh). */
export function fetchSnapshot() {
  return api<{ torrents: Torrent[]; categories: string[] }>(
    "/api/qb/snapshot"
  );
}

export function pauseTorrents(hashes: string[]) {
  return postJson("/api/qb/pause", { hashes: hashes.join("|") });
}

export function resumeTorrents(hashes: string[]) {
  return postJson("/api/qb/resume", { hashes: hashes.join("|") });
}

export function deleteTorrents(hashes: string[], deleteFiles: boolean) {
  return postJson("/api/qb/delete", { hashes: hashes.join("|"), deleteFiles });
}

export function setTorrentCategory(hashes: string[], category: string) {
  return postJson("/api/qb/category", { hashes: hashes.join("|"), category });
}

export function addTorrentUrl(urls: string, category?: string) {
  return postJson("/api/qb/add", { urls, category });
}

export function fetchRssFeeds() {
  return api<{ feeds: RssFeed[] }>("/api/qb/rss");
}

export function addRssFeed(url: string, path?: string) {
  return postJson("/api/qb/rss/add", { url, path });
}

export function removeRssFeed(path: string) {
  return postJson("/api/qb/rss/remove", { path });
}

export function refreshRssFeed(path: string) {
  return postJson("/api/qb/rss/refresh", { path });
}

export function markRssRead(
  path: string,
  articleId?: string
) {
  return postJson("/api/qb/rss/read", { path, articleId });
}

export type AppSettingsPayload = {
  locale: "zh-Hant" | "zh-Hans" | "en" | "ja" | null;
  theme: "light" | "dark" | null;
  quickAddCategory: string;
  persisted: boolean;
};

export function fetchAppSettings() {
  return api<AppSettingsPayload>("/api/settings");
}

export function saveAppSettings(patch: {
  locale?: AppSettingsPayload["locale"];
  theme?: AppSettingsPayload["theme"];
  quickAddCategory?: string;
}) {
  return api<AppSettingsPayload>("/api/settings", {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}
