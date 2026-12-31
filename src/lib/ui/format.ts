import {
  DEFAULT_LOCALE,
  stateMessageKey,
  translate,
  type Locale,
} from "@/lib/ui/i18n";

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  const value = bytes / 1024 ** i;
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[i]}`;
}

export function formatSpeed(bytesPerSec: number): string {
  if (!bytesPerSec) return "0 B/s";
  return `${formatBytes(bytesPerSec)}/s`;
}

export function formatEta(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0 || seconds >= 8640000) {
    return "∞";
  }
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function formatProgress(progress: number): string {
  return `${Math.min(100, Math.max(0, progress * 100)).toFixed(1)}%`;
}

const PAUSED_STATES = new Set([
  "pausedDL",
  "pausedUP",
  "stoppedDL",
  "stoppedUP",
]);

export function isPausedState(state: string): boolean {
  return PAUSED_STATES.has(state);
}

const ERROR_STATES = new Set(["error", "missingFiles"]);

export type TorrentTone = "active" | "paused" | "done" | "error";

/** What a row should convey at a glance. */
export function torrentTone(torrent: {
  state: string;
  progress: number;
}): TorrentTone {
  if (ERROR_STATES.has(torrent.state)) return "error";
  if (torrent.progress >= 1) return "done";
  return isPausedState(torrent.state) ? "paused" : "active";
}

/** Feed dates arrive as RFC 2822 or ISO text. Unparseable values are shown as sent. */
export function formatFeedDate(value: string, locale: Locale): string {
  const time = Date.parse(value);
  if (Number.isNaN(time)) return value;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(time);
}

export type StatusFilter = "all" | "downloading" | "paused" | "completed";

export const STATUS_FILTERS: StatusFilter[] = [
  "all",
  "downloading",
  "paused",
  "completed",
];

/** The status button steps through the filters in order and wraps around. */
export function nextStatusFilter(current: StatusFilter): StatusFilter {
  const index = STATUS_FILTERS.indexOf(current);
  return STATUS_FILTERS[(index + 1) % STATUS_FILTERS.length];
}

export function matchesStatusFilter(
  torrent: { state: string; progress: number },
  filter: StatusFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "paused") return isPausedState(torrent.state);
  if (filter === "completed") return torrent.progress >= 1;
  return !isPausedState(torrent.state) && torrent.progress < 1;
}

export function filterTorrents<T extends { state: string; progress: number }>(
  torrents: T[],
  filter: StatusFilter
): T[] {
  if (filter === "all") return torrents;
  return torrents.filter((torrent) => matchesStatusFilter(torrent, filter));
}

export function countByStatus(
  torrents: { state: string; progress: number }[]
): Record<StatusFilter, number> {
  const counts = { all: 0, downloading: 0, paused: 0, completed: 0 };
  for (const torrent of torrents) {
    for (const filter of STATUS_FILTERS) {
      if (matchesStatusFilter(torrent, filter)) counts[filter] += 1;
    }
  }
  return counts;
}

export function stateLabel(
  state: string,
  locale: Locale = DEFAULT_LOCALE
): string {
  const key = stateMessageKey(state);
  if (key) return translate(locale, key);
  return state;
}
