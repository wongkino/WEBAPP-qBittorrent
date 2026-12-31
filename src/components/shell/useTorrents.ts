"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  addTorrentUrl,
  deleteTorrents,
  fetchSnapshot,
  fetchTorrents,
  pauseTorrents,
  resumeTorrents,
  setTorrentCategory,
} from "@/lib/api/client";
import { mergeTorrents, type Torrent } from "@/lib/core/types";
import { isPausedState } from "@/lib/ui/format";

const POLL_MS_ACTIVE = 6000;
const POLL_MS_IDLE = 15000;
/** qBittorrent applies changes after it answers, so look once more shortly after. */
const SETTLE_MS = 1200;

export type TorrentAction =
  | { type: "pause" }
  | { type: "resume" }
  | { type: "delete"; deleteFiles: boolean }
  | { type: "category"; category: string };

function send(hashes: string[], action: TorrentAction): Promise<void> {
  switch (action.type) {
    case "pause":
      return pauseTorrents(hashes);
    case "resume":
      return resumeTorrents(hashes);
    case "delete":
      return deleteTorrents(hashes, action.deleteFiles);
    case "category":
      return setTorrentCategory(hashes, action.category);
  }
}

function needsFastPoll(items: Torrent[]): boolean {
  return items.some(
    (item) =>
      item.dlspeed > 0 ||
      item.upspeed > 0 ||
      (!isPausedState(item.state) && item.progress < 1)
  );
}

function sameNames(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((name, index) => name === b[index]);
}

/** Torrent list state: loading, polling, and actions. */
export function useTorrents({ polling }: { polling: boolean }) {
  const [torrents, setTorrents] = useState<Torrent[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [busyHashes, setBusyHashes] = useState<ReadonlySet<string>>(new Set());
  const torrentsRef = useRef(torrents);
  const lastIssued = useRef(0);
  const lastApplied = useRef(0);
  const hasCategories = useRef(false);
  const settleTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    torrentsRef.current = torrents;
  }, [torrents]);

  useEffect(() => () => window.clearTimeout(settleTimer.current), []);

  /**
   * Never rejects; failures land in `loadError`. Requests may overlap, and an
   * older response never replaces a newer one.
   */
  const load = useCallback(async (scope: "all" | "torrents") => {
    const id = ++lastIssued.current;
    try {
      let next: Torrent[];
      // Polling asks for torrents only, so a failed first load is made up for here.
      if (scope === "all" || !hasCategories.current) {
        const snapshot = await fetchSnapshot();
        next = snapshot.torrents;
        hasCategories.current = true;
        setCategories((prev) =>
          sameNames(prev, snapshot.categories) ? prev : snapshot.categories
        );
      } else {
        next = (await fetchTorrents()).torrents;
      }
      if (id < lastApplied.current) return;
      lastApplied.current = id;
      setTorrents((prev) => mergeTorrents(prev, next));
      setLoaded(true);
      setLoadError(null);
    } catch (err) {
      if (id >= lastApplied.current) setLoadError(err);
    }
  }, []);

  const refresh = useCallback(() => load("all"), [load]);

  const refreshAfterChange = useCallback(
    async (scope: "all" | "torrents") => {
      await load(scope);
      window.clearTimeout(settleTimer.current);
      settleTimer.current = window.setTimeout(
        () => void load("torrents"),
        SETTLE_MS
      );
    },
    [load]
  );

  /** Rejects only when the action itself fails, not when the refresh after it does. */
  const runAction = useCallback(
    async (hashes: string[], action: TorrentAction) => {
      setBusyHashes((prev) => new Set([...prev, ...hashes]));
      try {
        await send(hashes, action);
        await refreshAfterChange("torrents");
      } finally {
        setBusyHashes((prev) => {
          const next = new Set(prev);
          for (const hash of hashes) next.delete(hash);
          return next;
        });
      }
    },
    [refreshAfterChange]
  );

  /** Rejects only when adding fails. */
  const addTorrents = useCallback(
    async (urls: string, category: string) => {
      await addTorrentUrl(urls, category || undefined);
      await refreshAfterChange("all");
    },
    [refreshAfterChange]
  );

  useEffect(() => {
    if (!polling) return;
    let stopped = false;
    let timer: number | undefined;

    const schedule = () => {
      window.clearTimeout(timer);
      if (stopped || document.visibilityState === "hidden") return;
      timer = window.setTimeout(
        () => void tick(),
        needsFastPoll(torrentsRef.current) ? POLL_MS_ACTIVE : POLL_MS_IDLE
      );
    };
    const tick = async () => {
      await load("torrents");
      schedule();
    };
    const onVisibility = () => {
      window.clearTimeout(timer);
      if (document.visibilityState !== "hidden") void tick();
    };

    schedule();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [load, polling]);

  useEffect(() => {
    const onOnline = () => void load("all");
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [load]);

  return {
    torrents,
    categories,
    loaded,
    loadError,
    busyHashes,
    refresh,
    runAction,
    addTorrents,
  };
}
