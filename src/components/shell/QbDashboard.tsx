"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { LogoutButton } from "@/components/auth/LogoutButton";
import { SettingsPanel } from "@/components/settings/SettingsPanel";
import { AddTorrentFab } from "@/components/shell/AddTorrentFab";
import { AddTorrentForm } from "@/components/torrent/AddTorrentForm";
import { useI18n } from "@/components/ui/I18nProvider";
import { ListToolbar } from "@/components/torrent/ListToolbar";
import { LoadingState } from "@/components/state/LoadingState";
import { OfflineState } from "@/components/state/OfflineState";
import { PasteIcon, RefreshIcon, SettingsIcon, SpinnerIcon } from "@/components/ui/icons";
import { RssPanel } from "@/components/rss/RssPanel";
import { Sheet } from "@/components/ui/Sheet";
import { TabBar, type AppTab } from "@/components/shell/TabBar";
import { TorrentList } from "@/components/torrent/TorrentList";
import {
  addTorrentUrl,
  deleteTorrent,
  fetchSnapshot,
  fetchTorrents,
  pauseTorrent,
  resumeTorrent,
  setTorrentCategory,
} from "@/lib/api/client";
import {
  errMessage,
} from "@/lib/api/errors";
import { hydrateAppSettings } from "@/lib/ui/app-settings";
import { filterTorrents, isPausedState, type StatusFilter } from "@/lib/ui/format";
import { QUICK_ADD_FAB_POSITION_KEY } from "@/lib/ui/fab-position";
import { extractTorrentLinks, readQuickAddCategory } from "@/lib/ui/quick-add";
import {
  sortTorrents,
  torrentsEqual,
  type SortDir,
  type SortKey,
  type Torrent,
} from "@/lib/core/types";

const POLL_MS_ACTIVE = 6000;
const POLL_MS_IDLE = 15000;
const COMPACT_SCROLL_Y = 56;
const PTR_THRESHOLD = 64;
const PTR_MAX = 96;
const PTR_WHEEL_IDLE_MS = 160;
const TAB_SWIPE_PX = 72;
const TOAST_MS = 2800;
const BOOT_SCROLL_MS = 500;

function pageScrollTop() {
  return Math.max(
    window.scrollY || 0,
    document.documentElement.scrollTop || 0,
    document.body.scrollTop || 0
  );
}

function resetPageScroll() {
  window.scrollTo(0, 0);
  document.body.scrollTop = 0;
  document.documentElement.scrollTop = 0;
}

function pullDistance(delta: number) {
  return Math.min(Math.max(0, delta) * 0.45, PTR_MAX);
}

type SnapshotData = {
  torrents: Torrent[];
  categories: string[];
};

function pruneSelected(prev: Set<string>, hashes: Iterable<string>) {
  if (prev.size === 0) return prev;
  const alive = new Set(hashes);
  const kept = [...prev].filter((hash) => alive.has(hash));
  return kept.length === prev.size ? prev : new Set(kept);
}

function torrentsNeedFastPoll(items: Torrent[]): boolean {
  return items.some(
    (t) =>
      t.dlspeed > 0 ||
      t.upspeed > 0 ||
      (!isPausedState(t.state) && t.progress < 1)
  );
}

function AppMark({ compact = false }: { compact?: boolean }) {
  return (
    <img
      src="/icon.svg"
      alt=""
      width={compact ? 22 : 40}
      height={compact ? 22 : 40}
      className={compact ? "title__icon title__icon--compact" : "title__icon"}
    />
  );
}

export function QbDashboard({ hideLogout = false }: { hideLogout?: boolean }) {
  const { t, locale, setLocale } = useI18n();
  const [torrents, setTorrents] = useState<Torrent[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [listError, setListError] = useState<string | null>(null);
  const [busyHash, setBusyHash] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>("added_on");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [tab, setTab] = useState<AppTab>("downloads");
  const [compact, setCompact] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [quickBusy, setQuickBusy] = useState(false);
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(
    null
  );
  const [ptrPull, setPtrPull] = useState(0);
  const [ptrRefreshing, setPtrRefreshing] = useState(false);
  const [online, setOnline] = useState(true);
  const [tabDir, setTabDir] = useState<"left" | "right">("left");
  const refreshInflight = useRef(false);
  const ptrStartY = useRef<number | null>(null);
  const ptrPulling = useRef(false);
  const ptrPullRef = useRef(0);
  const ptrRefreshingRef = useRef(false);
  const ptrWheelTimer = useRef<number | null>(null);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);
  const toastTimer = useRef<number | null>(null);
  const torrentsRef = useRef(torrents);
  const addOpenRef = useRef(addOpen);
  const settingsOpenRef = useRef(settingsOpen);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    return () => {
      if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    };
  }, []);

  useEffect(() => {
    const bootUntil = { current: Date.now() + BOOT_SCROLL_MS };
    const scrollTop = () => {
      if (Date.now() > bootUntil.current) return;
      resetPageScroll();
    };

    scrollTop();
    const raf = requestAnimationFrame(scrollTop);
    const timer = window.setTimeout(scrollTop, 0);
    const onPageShow = () => {
      bootUntil.current = Date.now() + BOOT_SCROLL_MS;
      resetPageScroll();
    };

    window.visualViewport?.addEventListener("resize", scrollTop);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.visualViewport?.removeEventListener("resize", scrollTop);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, []);

  useEffect(() => {
    if (booting) return;

    const bootUntil = Date.now() + BOOT_SCROLL_MS;
    const scrollTop = () => {
      if (Date.now() > bootUntil) return;
      resetPageScroll();
    };

    scrollTop();
    const raf = requestAnimationFrame(scrollTop);
    const timer = window.setTimeout(scrollTop, 50);

    window.visualViewport?.addEventListener("resize", scrollTop);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.visualViewport?.removeEventListener("resize", scrollTop);
    };
  }, [booting]);

  useEffect(() => {
    if (booting) return;
    const onScroll = () => setCompact(pageScrollTop() > COMPACT_SCROLL_Y);
    onScroll();
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => document.removeEventListener("scroll", onScroll, true);
  }, [booting]);

  useEffect(() => {
    const sync = () => {
      const next = navigator.onLine;
      setOnline(next);
      if (next) setListError(null);
    };
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  const completedHashes = useMemo(
    () =>
      torrents
        .filter((torrent) => torrent.progress >= 1)
        .map((torrent) => torrent.hash),
    [torrents]
  );

  const visibleTorrents = useMemo(
    () =>
      sortTorrents(filterTorrents(torrents, statusFilter), sortKey, sortDir),
    [torrents, statusFilter, sortKey, sortDir]
  );

  const handleError = useCallback(
    (err: unknown, fallbackKey: "app.refreshFailed" | "app.actionFailed") => {
      if (!navigator.onLine) {
        setOnline(false);
        setListError(t("pwa.offlineBanner"));
        return;
      }
      setListError(errMessage(err, t(fallbackKey)));
    },
    [t]
  );
  const handleErrorRef = useRef(handleError);
  const runRefreshRef = useRef<() => Promise<void>>(async () => undefined);

  useEffect(() => {
    torrentsRef.current = torrents;
    addOpenRef.current = addOpen;
    settingsOpenRef.current = settingsOpen;
    ptrRefreshingRef.current = ptrRefreshing;
    handleErrorRef.current = handleError;
  }, [addOpen, handleError, ptrRefreshing, settingsOpen, torrents]);

  const applySnapshot = useCallback((next: SnapshotData) => {
    setTorrents((prev) =>
      torrentsEqual(prev, next.torrents) ? prev : next.torrents
    );
    setCategories((prev) =>
      prev.length === next.categories.length &&
      prev.every((name, i) => name === next.categories[i])
        ? prev
        : next.categories
    );
    setSelected((prev) =>
      pruneSelected(
        prev,
        next.torrents.map((item) => item.hash)
      )
    );
    setListError(null);
  }, []);

  const refreshTorrents = useCallback(async () => {
    if (refreshInflight.current) return;
    refreshInflight.current = true;
    try {
      const { torrents: next } = await fetchTorrents();
      setTorrents((prev) => (torrentsEqual(prev, next) ? prev : next));
      setSelected((prev) =>
        pruneSelected(
          prev,
          next.map((item) => item.hash)
        )
      );
      setListError(null);
    } finally {
      refreshInflight.current = false;
    }
  }, []);

  const refreshAll = useCallback(
    async () => {
      if (refreshInflight.current) return;
      refreshInflight.current = true;
      try {
        applySnapshot(await fetchSnapshot());
      } finally {
        refreshInflight.current = false;
      }
    },
    [applySnapshot]
  );

  const runRefresh = useCallback(async () => {
    try {
      await refreshAll();
      setOnline(navigator.onLine);
    } catch (err) {
      handleError(err, "app.refreshFailed");
    }
  }, [handleError, refreshAll]);

  useEffect(() => {
    runRefreshRef.current = runRefresh;
  }, [runRefresh]);

  function changeTab(next: AppTab, dir?: "left" | "right") {
    setTab((prev) => (prev === next ? prev : next));
    setTabDir(dir ?? (next === "rss" ? "left" : "right"));
    resetPageScroll();
    setCompact(false);
  }

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      refreshAll(),
      hydrateAppSettings(setLocale).catch(() => undefined),
    ])
      .catch((err) => {
        if (!cancelled) handleErrorRef.current(err, "app.refreshFailed");
      })
      .finally(() => {
        if (!cancelled) setBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshAll, setLocale]);

  useEffect(() => {
    if (booting) return;

    const clearWheelTimer = () => {
      if (ptrWheelTimer.current !== null) {
        window.clearTimeout(ptrWheelTimer.current);
        ptrWheelTimer.current = null;
      }
    };

    const settleWheelPull = () => {
      ptrWheelTimer.current = null;
      if (!ptrPulling.current || ptrRefreshingRef.current) return;
      const shouldRefresh = ptrPullRef.current >= PTR_THRESHOLD;
      ptrPulling.current = false;
      ptrStartY.current = null;
      ptrPullRef.current = 0;
      setPtrPull(0);
      if (!shouldRefresh) return;
      ptrRefreshingRef.current = true;
      setPtrRefreshing(true);
      void runRefreshRef.current().finally(() => {
        ptrRefreshingRef.current = false;
        setPtrRefreshing(false);
      });
    };

    const onWheel = (event: WheelEvent) => {
      if (addOpenRef.current || settingsOpenRef.current) return;
      if (ptrRefreshingRef.current) return;
      if (pageScrollTop() > 0) {
        if (ptrPulling.current && ptrStartY.current == null) {
          ptrPulling.current = false;
          ptrPullRef.current = 0;
          setPtrPull(0);
        }
        return;
      }
      if (event.deltaY >= 0) {
        if (ptrPulling.current && ptrStartY.current == null) {
          clearWheelTimer();
          settleWheelPull();
        }
        return;
      }

      event.preventDefault();
      ptrPulling.current = true;
      ptrStartY.current = null;
      const next = Math.min(
        ptrPullRef.current + Math.abs(event.deltaY) * 0.45,
        PTR_MAX
      );
      ptrPullRef.current = next;
      setPtrPull(next);
      clearWheelTimer();
      ptrWheelTimer.current = window.setTimeout(settleWheelPull, PTR_WHEEL_IDLE_MS);
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("wheel", onWheel);
      clearWheelTimer();
    };
  }, [booting]);

  useEffect(() => {
    if (booting || tab !== "downloads" || addOpen) return;

    let id: number | null = null;

    const pollMs = () =>
      torrentsNeedFastPoll(torrentsRef.current) ? POLL_MS_ACTIVE : POLL_MS_IDLE;

    let currentMs = pollMs();

    const poll = () => {
      if (document.visibilityState === "hidden") return;
      void refreshTorrents()
        .catch((err) => handleError(err, "app.refreshFailed"))
        .finally(() => {
          const next = pollMs();
          if (next === currentMs || id === null) return;
          currentMs = next;
          window.clearInterval(id);
          id = window.setInterval(poll, currentMs);
        });
    };

    const schedule = () => {
      if (id !== null) window.clearInterval(id);
      currentMs = pollMs();
      id = window.setInterval(poll, currentMs);
    };

    const stop = () => {
      if (id === null) return;
      window.clearInterval(id);
      id = null;
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        stop();
        return;
      }
      poll();
      schedule();
    };

    if (document.visibilityState !== "hidden") schedule();

    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [addOpen, booting, handleError, refreshTorrents, tab]);

  async function withBusy(hash: string, action: () => Promise<void>) {
    setBusyHash(hash);
    try {
      await action();
      await refreshTorrents();
    } catch (err) {
      handleError(err, "app.actionFailed");
    } finally {
      setBusyHash(null);
    }
  }

  function toggleSelect(hash: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(hash)) next.delete(hash);
      else next.add(hash);
      return next;
    });
  }

  function setPull(next: number) {
    ptrPullRef.current = next;
    setPtrPull(next);
  }

  async function finishPullRefresh() {
    const shouldRefresh = ptrPullRef.current >= PTR_THRESHOLD;
    ptrPulling.current = false;
    ptrStartY.current = null;
    setPull(0);
    if (!shouldRefresh || ptrRefreshingRef.current) return;
    ptrRefreshingRef.current = true;
    setPtrRefreshing(true);
    await runRefresh();
    ptrRefreshingRef.current = false;
    setPtrRefreshing(false);
  }

  function onPtrDown(event: ReactPointerEvent<HTMLElement>) {
    swipeStart.current = { x: event.clientX, y: event.clientY };
    if (ptrRefreshingRef.current) return;
    if (pageScrollTop() > 0) return;
    ptrStartY.current = event.clientY;
    ptrPulling.current = true;
  }

  function onPtrMove(event: ReactPointerEvent<HTMLElement>) {
    if (!ptrPulling.current || ptrStartY.current == null) return;
    if (event.pointerType === "mouse" && event.buttons === 0) return;
    if (pageScrollTop() > 0) {
      ptrPulling.current = false;
      setPull(0);
      return;
    }
    const next = pullDistance(event.clientY - ptrStartY.current);
    if (next > 8 && !event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setPull(next);
  }

  async function onPtrUp(event: ReactPointerEvent<HTMLElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (start && !addOpen && !settingsOpen) {
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (Math.abs(dx) >= TAB_SWIPE_PX && Math.abs(dx) >= Math.abs(dy) * 1.4) {
        if (dx < 0 && tab === "downloads") changeTab("rss", "left");
        else if (dx > 0 && tab === "rss") changeTab("downloads", "right");
      }
    }

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (!ptrPulling.current) return;
    await finishPullRefresh();
  }

  function resetPointers() {
    ptrPulling.current = false;
    ptrStartY.current = null;
    swipeStart.current = null;
    setPull(0);
  }

  function showToast(text: string, error = false) {
    if (toastTimer.current !== null) window.clearTimeout(toastTimer.current);
    setToast({ text, error });
    toastTimer.current = window.setTimeout(() => {
      setToast(null);
      toastTimer.current = null;
    }, TOAST_MS);
  }

  async function handleQuickAdd() {
    if (quickBusy) return;
    setQuickBusy(true);
    try {
      if (!navigator.clipboard?.readText) {
        showToast(t("add.clipboardFailed"), true);
        return;
      }
      let text = "";
      try {
        text = (await navigator.clipboard.readText()).trim();
      } catch {
        showToast(t("add.clipboardFailed"), true);
        return;
      }
      if (!text) {
        showToast(t("add.clipboardEmpty"), true);
        return;
      }
      const links = extractTorrentLinks(text);
      if (!links.length) {
        showToast(t("quickAdd.noLink"), true);
        return;
      }
      const category = readQuickAddCategory();
      await addTorrentUrl(links.join("\n"), category || undefined);
      await refreshAll();
      showToast(t("quickAdd.success"));
    } catch (err) {
      if (!navigator.onLine) handleError(err, "app.actionFailed");
      showToast(errMessage(err, t("add.failed")), true);
    } finally {
      setQuickBusy(false);
    }
  }

  const headerTools = (
    <div className="header-tools">
      {hideLogout ? null : <LogoutButton />}
      <button
        type="button"
        className="btn btn--icon btn--sm"
        aria-label={t("settings.title")}
        title={t("settings.title")}
        onClick={() => {
          setAddOpen(false);
          setSettingsOpen(true);
        }}
      >
        <SettingsIcon />
      </button>
    </div>
  );

  if (booting) {
    return (
      <>
        {headerTools}
        <main className="shell shell--app">
          <header className="header">
            <h1 className="title">
              <AppMark />
              qBittorrent
            </h1>
          </header>
          <LoadingState />
        </main>
      </>
    );
  }

  const selectedHashes = [...selected];
  const ptrActive = ptrRefreshing || ptrPull > 8;
  const showOfflineEmpty = !online && torrents.length === 0;

  return (
    <>
      {headerTools}
      <main
        className="shell shell--app"
        onPointerDown={onPtrDown}
        onPointerMove={onPtrMove}
        onPointerUp={(event) => void onPtrUp(event)}
        onPointerCancel={resetPointers}
      >
        <div
          className={`nav-compact${compact ? " nav-compact--visible" : ""}`}
          aria-hidden={!compact}
        >
          <span className="nav-compact__title">
            <AppMark compact />
            qBittorrent
          </span>
        </div>

        {!online && torrents.length > 0 ? (
          <p className="offline-banner" role="status">
            <span className="offline-banner__dot" aria-hidden="true" />
            {t("pwa.offlineBanner")}
          </p>
        ) : null}

        <div
          className={`ptr${ptrActive ? " ptr--active" : ""}${
            ptrRefreshing ? " ptr--refreshing" : ""
          }${ptrPull >= PTR_THRESHOLD && !ptrRefreshing ? " ptr--armed" : ""}`}
          style={{ height: ptrRefreshing ? 48 : ptrPull }}
          aria-hidden={!ptrActive}
        >
          <span className="ptr__inner">
            <span className="ptr__icon" aria-hidden="true">
              <RefreshIcon size={18} />
            </span>
            <span className="ptr__label">
              {ptrRefreshing
                ? t("app.refreshing")
                : ptrPull >= PTR_THRESHOLD
                  ? t("app.refresh")
                  : t("app.pullToRefresh")}
            </span>
          </span>
        </div>

        <header
          className={`header header--large${compact ? " header--faded" : ""}`}
        >
          <h1 className="title">
            <AppMark />
            qBittorrent
          </h1>
        </header>

        {listError && !showOfflineEmpty ? (
          <p className="error">{listError}</p>
        ) : null}

        {showOfflineEmpty ? (
          <OfflineState onRetry={() => void runRefresh()} />
        ) : (
          <div className={`tab-panel tab-panel--${tabDir}`} key={tab}>
            {tab === "rss" ? (
              <RssPanel
                categories={categories}
                onAdded={() => {
                  void refreshTorrents().catch(() => undefined);
                }}
              />
            ) : (
              <>
                <ListToolbar
                  sortKey={sortKey}
                  sortDir={sortDir}
                  statusFilter={statusFilter}
                  selectionMode={selectionMode}
                  selectedCount={selected.size}
                  totalCount={visibleTorrents.length}
                  busy={busyHash !== null}
                  onSortPick={(key) => {
                    if (key === sortKey) {
                      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
                      return;
                    }
                    setSortKey(key);
                    setSortDir("asc");
                  }}
                  onStatusFilterChange={setStatusFilter}
                  onToggleSelectionMode={() => {
                    setSelectionMode((prev) => !prev);
                    setSelected(new Set());
                  }}
                  onSelectAll={() =>
                    setSelected(
                      new Set(visibleTorrents.map((torrent) => torrent.hash))
                    )
                  }
                  onClearSelection={() => setSelected(new Set())}
                  onBatchPause={() =>
                    void withBusy("*", () => pauseTorrent(selectedHashes))
                  }
                  onBatchResume={() =>
                    void withBusy("*", () =>
                      resumeTorrent(selectedHashes)
                    )
                  }
                  onBatchDelete={(deleteFiles) =>
                    void withBusy("*", async () => {
                      await deleteTorrent(selectedHashes, deleteFiles);
                      setSelected(new Set());
                    })
                  }
                  completedCount={completedHashes.length}
                  onRemoveCompleted={() =>
                    void withBusy("*", async () => {
                      await deleteTorrent(completedHashes, false);
                      setSelected((prev) => {
                        const next = new Set(prev);
                        for (const hash of completedHashes) next.delete(hash);
                        return next;
                      });
                    })
                  }
                />
                <TorrentList
                  torrents={visibleTorrents}
                  categories={categories}
                  busyHash={busyHash}
                  selected={selected}
                  selectionMode={selectionMode}
                  filterActive={statusFilter !== "all"}
                  onToggleSelect={toggleSelect}
                  onPause={(hash) =>
                    void withBusy(hash, () => pauseTorrent(hash))
                  }
                  onResume={(hash) =>
                    void withBusy(hash, () => resumeTorrent(hash))
                  }
                  onDelete={(hash, deleteFiles) =>
                    void withBusy(hash, () =>
                      deleteTorrent(hash, deleteFiles)
                    )
                  }
                  onCategoryChange={(hash, category) =>
                    void withBusy(hash, () =>
                      setTorrentCategory(hash, category)
                    )
                  }
                />
              </>
            )}
          </div>
        )}
      </main>

      {tab === "downloads" && online ? (
        <>
          <AddTorrentFab
            onOpen={() => void handleQuickAdd()}
            labelKey={quickBusy ? "quickAdd.adding" : "quickAdd.fab"}
            storageKey={QUICK_ADD_FAB_POSITION_KEY}
            className="fab--quick"
            disabled={quickBusy}
            icon={
              quickBusy ? (
                <SpinnerIcon size={24} className="fab__spinner" />
              ) : (
                <PasteIcon size={24} />
              )
            }
          />
          <AddTorrentFab
            onOpen={() => {
              setSettingsOpen(false);
              setAddOpen(true);
            }}
          />
        </>
      ) : null}

      <TabBar tab={tab} onTabChange={(next) => changeTab(next)} />

      {toast ? (
        <p
          className={`app-toast${toast.error ? " app-toast--error" : ""}`}
          role="status"
        >
          {toast.text}
        </p>
      ) : null}

      {addOpen ? (
        <Sheet title={t("add.title")} onClose={() => setAddOpen(false)}>
          <AddTorrentForm
            categories={categories}
            onSuccess={() => setAddOpen(false)}
            onSubmit={async (urls, category) => {
              await addTorrentUrl(urls, category || undefined);
              await refreshAll();
            }}
          />
        </Sheet>
      ) : null}

      {settingsOpen ? (
        <Sheet title={t("settings.title")} onClose={() => setSettingsOpen(false)}>
          <SettingsPanel categories={categories} />
        </Sheet>
      ) : null}

    </>
  );
}
