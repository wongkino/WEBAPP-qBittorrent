import type { ApiErrorCode } from "@/lib/api/errors";
import { env } from "@/lib/core/env";
import type { RssArticle, RssFeed, Torrent } from "@/lib/core/types";

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

/** Without a limit, one stuck connection would hold a browser request open forever. */
const QB_TIMEOUT_MS = 15_000;

export class QBitError extends Error {
  constructor(
    message: string,
    /** Status returned to the browser. */
    readonly status: number,
    readonly code: ApiErrorCode = "unknown",
    /** Status qBittorrent answered with, when it answered at all. */
    readonly upstreamStatus?: number
  ) {
    super(message);
    this.name = "QBitError";
  }
}

function getConfig() {
  const baseUrl = env("QBITTORRENT_URL")?.replace(/\/+$/, "");
  const username = env("QBITTORRENT_USERNAME");
  const password = env("QBITTORRENT_PASSWORD");
  if (!baseUrl || !URL.canParse(baseUrl) || !username || !password) {
    throw new QBitError(
      "qBittorrent is not configured",
      500,
      "qb_not_configured"
    );
  }
  return { baseUrl, username, password };
}

function basicAuthHeader(username: string, password: string): string {
  return `Basic ${Buffer.from(`${username}:${password}`, "utf8").toString("base64")}`;
}

function connectionError(err: unknown): QBitError {
  if (err instanceof Error && err.name === "TimeoutError") {
    return new QBitError("qBittorrent timed out", 504, "qb_timeout");
  }
  const cause = err instanceof Error ? (err.cause as { code?: string }) : null;
  const detail =
    cause?.code ?? (err instanceof Error ? err.message : "network error");
  return new QBitError(
    `Failed to reach qBittorrent (${detail})`,
    502,
    "qb_unreachable"
  );
}

/** Sends one request and returns the body. Every failure becomes a `QBitError`. */
async function qbRequest(path: string, init: RequestInit = {}): Promise<string> {
  const { baseUrl, username, password } = getConfig();
  // URL.origin drops default ports, which qBittorrent's CSRF check compares strictly.
  const origin = new URL(baseUrl).origin;
  const headers = new Headers(init.headers);
  headers.set("Referer", `${origin}/`);
  headers.set("Origin", origin);
  headers.set("Authorization", basicAuthHeader(username, password));
  headers.set("User-Agent", USER_AGENT);
  headers.set("Accept", "text/plain, */*");

  let res: Response;
  let text: string;
  try {
    res = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(QB_TIMEOUT_MS),
    });
    text = await res.text();
  } catch (err) {
    throw connectionError(err);
  }

  if (!res.ok) {
    const denied = res.status === 401 || res.status === 403;
    const detail = text.trim().slice(0, 120);
    throw new QBitError(
      `qBittorrent request failed (${res.status})${detail ? `: ${detail}` : ""}`,
      502,
      denied ? "qb_auth" : "unknown",
      res.status
    );
  }
  return text;
}

async function getJson<T>(path: string): Promise<T> {
  const text = await qbRequest(path);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new QBitError("qBittorrent returned an unexpected response", 502);
  }
}

function postForm(
  path: string,
  fields: Record<string, string>
): Promise<string> {
  return qbRequest(path, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams(fields),
  });
}

/** Prefer v5 stop/start; v4 answers 404 for those, so retry with pause/resume. */
async function postWithFallback(
  primary: string,
  fallback: string,
  fields: Record<string, string>
): Promise<void> {
  try {
    await postForm(primary, fields);
  } catch (err) {
    if (!(err instanceof QBitError) || err.upstreamStatus !== 404) throw err;
    await postForm(fallback, fields);
  }
}

type RawTorrent = Record<string, unknown>;

function projectTorrent(raw: RawTorrent): Torrent {
  return {
    hash: String(raw.hash ?? ""),
    name: String(raw.name ?? ""),
    size: Number(raw.size) || 0,
    progress: Number(raw.progress) || 0,
    dlspeed: Number(raw.dlspeed) || 0,
    upspeed: Number(raw.upspeed) || 0,
    state: String(raw.state ?? "unknown"),
    eta: Number(raw.eta) || 0,
    category: String(raw.category ?? ""),
    added_on: Number(raw.added_on) || 0,
  };
}

export async function listTorrents(): Promise<Torrent[]> {
  const raw = await getJson<RawTorrent[]>("/api/v2/torrents/info");
  return raw.map(projectTorrent);
}

export async function listCategories(): Promise<string[]> {
  const raw = await getJson<Record<string, unknown>>(
    "/api/v2/torrents/categories"
  );
  return Object.keys(raw).sort((a, b) => a.localeCompare(b, "zh-Hant"));
}

export async function pauseTorrents(hashes: string): Promise<void> {
  await postWithFallback("/api/v2/torrents/stop", "/api/v2/torrents/pause", {
    hashes,
  });
}

export async function resumeTorrents(hashes: string): Promise<void> {
  await postWithFallback("/api/v2/torrents/start", "/api/v2/torrents/resume", {
    hashes,
  });
}

export async function deleteTorrents(
  hashes: string,
  deleteFiles: boolean
): Promise<void> {
  await postForm("/api/v2/torrents/delete", {
    hashes,
    deleteFiles: deleteFiles ? "true" : "false",
  });
}

export async function setTorrentCategory(
  hashes: string,
  category: string
): Promise<void> {
  await postForm("/api/v2/torrents/setCategory", { hashes, category });
}

export async function addTorrent(
  urls: string,
  category?: string
): Promise<void> {
  const fields: Record<string, string> = { urls };
  if (category) fields.category = category;
  // qBittorrent answers 200 with the body "Fails." when it refuses every link.
  const result = await postForm("/api/v2/torrents/add", fields);
  if (/^fails\.?$/i.test(result.trim())) {
    throw new QBitError(
      "qBittorrent did not accept the link",
      422,
      "add_rejected"
    );
  }
}

function isRssFeedNode(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const obj = value as Record<string, unknown>;
  return typeof obj.url === "string" || Array.isArray(obj.articles);
}

function projectArticle(raw: Record<string, unknown>): RssArticle {
  const torrentUrl =
    String(raw.torrentURL ?? raw.torrentUrl ?? raw.link ?? "").trim() ||
    String(raw.link ?? "").trim();
  return {
    id: String(raw.id ?? raw.guid ?? raw.title ?? ""),
    title: String(raw.title ?? ""),
    torrentUrl,
    link: String(raw.link ?? ""),
    date: String(raw.date ?? raw.pubDate ?? ""),
    isRead: Boolean(raw.isRead),
  };
}

function flattenRssItems(
  node: unknown,
  parentPath = ""
): RssFeed[] {
  if (!node || typeof node !== "object") return [];
  const feeds: RssFeed[] = [];

  for (const [name, value] of Object.entries(node as Record<string, unknown>)) {
    const path = parentPath ? `${parentPath}\\${name}` : name;

    if (typeof value === "string") {
      feeds.push({
        path,
        url: value,
        title: name,
        isLoading: false,
        hasError: false,
        articles: [],
      });
      continue;
    }

    if (isRssFeedNode(value)) {
      const articlesRaw = Array.isArray(value.articles) ? value.articles : [];
      feeds.push({
        path,
        url: String(value.url ?? ""),
        title: String(value.title ?? name),
        isLoading: Boolean(value.isLoading),
        hasError: Boolean(value.hasError),
        articles: articlesRaw
          .filter((a): a is Record<string, unknown> => !!a && typeof a === "object")
          .map(projectArticle),
      });
      continue;
    }

    if (value && typeof value === "object") {
      feeds.push(...flattenRssItems(value, path));
    }
  }

  return feeds;
}

export async function listRssFeeds(): Promise<RssFeed[]> {
  const raw = await getJson<Record<string, unknown>>(
    "/api/v2/rss/items?withData=true"
  );
  return flattenRssItems(raw).sort((a, b) =>
    a.path.localeCompare(b.path, "zh-Hant")
  );
}

export async function addRssFeed(url: string, path?: string): Promise<void> {
  const fields: Record<string, string> = { url };
  if (path?.trim()) fields.path = path.trim();
  await postForm("/api/v2/rss/addFeed", fields);
}

export async function removeRssItem(path: string): Promise<void> {
  await postForm("/api/v2/rss/removeItem", { path });
}

export async function refreshRssItem(itemPath: string): Promise<void> {
  await postForm("/api/v2/rss/refreshItem", { itemPath });
}

export async function markRssArticleRead(
  itemPath: string,
  articleId?: string
): Promise<void> {
  const fields: Record<string, string> = { itemPath };
  if (articleId) fields.articleId = articleId;
  await postForm("/api/v2/rss/markAsRead", fields);
}
