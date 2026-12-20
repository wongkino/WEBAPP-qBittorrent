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
  if (options?.syncServer === false) return;
  void import("@/lib/ui/app-settings").then(({ persistRemoteSettings }) => {
    persistRemoteSettings({ quickAddCategory: value });
  });
}

/** Pull magnet links and http(s) torrent URLs out of clipboard text. */
export function extractTorrentLinks(text: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const patterns = [/magnet:\?[^\s<>"']+/gi, /https?:\/\/[^\s<>"']+/gi];
  for (const pattern of patterns) {
    for (const match of text.match(pattern) ?? []) {
      const value = match.replace(/[),.;]+$/g, "");
      const key = value.toLowerCase();
      if (!value || seen.has(key)) continue;
      seen.add(key);
      found.push(value);
    }
  }
  return found;
}
