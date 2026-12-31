import { syncSettings } from "@/lib/ui/settings-sync";

const QUICK_ADD_CATEGORY_KEY = "tg-dl-quick-add-category";

export function readQuickAddCategory(): string {
  try {
    return localStorage.getItem(QUICK_ADD_CATEGORY_KEY)?.trim() ?? "";
  } catch {
    return "";
  }
}

export function writeQuickAddCategory(
  category: string,
  options?: { syncServer?: boolean }
) {
  const value = category.trim();
  try {
    if (value) localStorage.setItem(QUICK_ADD_CATEGORY_KEY, value);
    else localStorage.removeItem(QUICK_ADD_CATEGORY_KEY);
  } catch {
    /* ignore */
  }
  if (options?.syncServer !== false) syncSettings({ quickAddCategory: value });
}

const MAGNET_PATTERN = /magnet:\?[^\s<>"']+/gi;
const URL_PATTERN = /https?:\/\/[^\s<>"']+/gi;

/** v1 (hex or base32) and v2 info hashes, which qBittorrent also accepts on their own. */
const INFO_HASH_PATTERN = /^\s*(?:[a-f0-9]{40}|[a-z2-7]{32}|[a-f0-9]{64})\s*$/im;

/** qBittorrent often answers "Ok." to plain text, so catch it before sending. */
export function hasTorrentSource(text: string): boolean {
  return extractTorrentLinks(text).length > 0 || INFO_HASH_PATTERN.test(text);
}

/** Pull magnet links and http(s) torrent URLs out of clipboard text. */
export function extractTorrentLinks(text: string): string[] {
  const magnets = text.match(MAGNET_PATTERN) ?? [];
  // A magnet can carry unescaped tracker URLs, which are not downloads themselves.
  const urls = text.replace(MAGNET_PATTERN, " ").match(URL_PATTERN) ?? [];

  const found = new Map<string, string>();
  for (const match of [...magnets, ...urls]) {
    const value = match.replace(/[),.;]+$/g, "");
    const key = value.toLowerCase();
    if (!found.has(key)) found.set(key, value);
  }
  return [...found.values()];
}
