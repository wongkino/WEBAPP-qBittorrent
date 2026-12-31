export type Torrent = {
  hash: string;
  name: string;
  size: number;
  progress: number;
  dlspeed: number;
  upspeed: number;
  state: string;
  eta: number;
  category: string;
  added_on: number;
};

export type SortKey =
  | "added_on"
  | "name"
  | "progress"
  | "size"
  | "eta";

export type SortDir = "asc" | "desc";

export type RssArticle = {
  id: string;
  title: string;
  torrentUrl: string;
  link: string;
  date: string;
  isRead: boolean;
};

export type RssFeed = {
  path: string;
  url: string;
  title: string;
  isLoading: boolean;
  hasError: boolean;
  articles: RssArticle[];
};

function torrentEqual(x: Torrent, y: Torrent): boolean {
  return (
    x.name === y.name &&
    x.size === y.size &&
    x.progress === y.progress &&
    x.dlspeed === y.dlspeed &&
    x.upspeed === y.upspeed &&
    x.state === y.state &&
    x.eta === y.eta &&
    x.category === y.category &&
    x.added_on === y.added_on
  );
}

/**
 * Keeps the previous object for every unchanged torrent, and the previous array
 * when nothing changed, so memoized rows skip rendering between polls.
 */
export function mergeTorrents(prev: Torrent[], next: Torrent[]): Torrent[] {
  const known = new Map(prev.map((item) => [item.hash, item]));
  let changed = prev.length !== next.length;
  const merged = next.map((item, index) => {
    const old = known.get(item.hash);
    const kept = old && torrentEqual(old, item) ? old : item;
    if (kept !== prev[index]) changed = true;
    return kept;
  });
  return changed ? merged : prev;
}

export function sortTorrents(
  torrents: Torrent[],
  key: SortKey,
  dir: SortDir
): Torrent[] {
  const sorted = [...torrents];
  const sign = dir === "asc" ? 1 : -1;
  sorted.sort((a, b) => {
    let cmp = 0;
    switch (key) {
      case "name":
        cmp = a.name.localeCompare(b.name, "zh-Hant");
        break;
      case "progress":
        cmp = a.progress - b.progress;
        break;
      case "size":
        cmp = a.size - b.size;
        break;
      case "eta":
        cmp = a.eta - b.eta;
        break;
      case "added_on":
      default:
        cmp = a.added_on - b.added_on;
        break;
    }
    if (cmp === 0) cmp = a.name.localeCompare(b.name, "zh-Hant");
    return cmp * sign;
  });
  return sorted;
}
