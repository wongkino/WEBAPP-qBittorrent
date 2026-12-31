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
import { RssPanel } from "@/components/rss/RssPanel";
import { SettingsPanel } from "@/components/settings/SettingsPanel";
import { AddTorrentFab } from "@/components/shell/AddTorrentFab";
import { TabBar, type AppTab } from "@/components/shell/TabBar";
import { useOnline } from "@/components/shell/useOnline";
import { usePullToRefresh } from "@/components/shell/usePullToRefresh";
import { useToast } from "@/components/shell/useToast";
import {
  useTorrents,
  type TorrentAction,
} from "@/components/shell/useTorrents";
import { ErrorState } from "@/components/state/ErrorState";
import { LoadingState } from "@/components/state/LoadingState";
import { OfflineState } from "@/components/state/OfflineState";
import { AddTorrentForm } from "@/components/torrent/AddTorrentForm";
import { BatchBar } from "@/components/torrent/BatchBar";
import { ListToolbar } from "@/components/torrent/ListToolbar";
import { TorrentList } from "@/components/torrent/TorrentList";
import { AppMark } from "@/components/ui/AppMark";
import { useI18n } from "@/components/ui/I18nProvider";
import { IconButton } from "@/components/ui/IconButton";
import {
  PasteIcon,
  RefreshIcon,
  SettingsIcon,
  SpinnerIcon,
} from "@/components/ui/icons";
import { Sheet } from "@/components/ui/Sheet";
import { errorText } from "@/lib/api/errors";
import { sortTorrents, type SortDir, type SortKey } from "@/lib/core/types";
import { hydrateAppSettings } from "@/lib/ui/app-settings";
import { readClipboardText } from "@/lib/ui/clipboard";
import { QUICK_ADD_FAB_POSITION_KEY } from "@/lib/ui/fab-position";
import {
  countByStatus,
  filterTorrents,
  type StatusFilter,
} from "@/lib/ui/format";
import { pageScrollTop, resetPageScroll } from "@/lib/ui/page-scroll";
import { extractTorrentLinks, readQuickAddCategory } from "@/lib/ui/quick-add";

const COMPACT_SCROLL_Y = 56;
const TAB_SWIPE_PX = 72;
const BOOT_SCROLL_MS = 500;
const NO_SELECTION: ReadonlySet<string> = new Set();

/** iOS can restore or shift the scroll position while the app starts. Hold it at the top. */
function useScrollTopOnBoot(booting: boolean) {
  useEffect(() => {
    let holdUntil = Date.now() + BOOT_SCROLL_MS;
    const hold = () => {
      if (Date.now() <= holdUntil) resetPageScroll();
    };
    const onPageShow = () => {
      holdUntil = Date.now() + BOOT_SCROLL_MS;
      resetPageScroll();
    };

    hold();
    const raf = requestAnimationFrame(hold);
    const timer = window.setTimeout(hold, 50);
    window.visualViewport?.addEventListener("resize", hold);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.visualViewport?.removeEventListener("resize", hold);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [booting]);
}

export function QbDashboard({ hideLogout = false }: { hideLogout?: boolean }) {
  const { t } = useI18n();
  const online = useOnline();
  const { toast, showToast } = useToast();
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<AppTab>("downloads");
  const [compact, setCompact] = useState(false);
  const [sheet, setSheet] = useState<"add" | "settings" | null>(null);
  const [quickBusy, setQuickBusy] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>("added_on");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectionMode, setSelectionMode] = useState(false);
  const [picked, setPicked] = useState(NO_SELECTION);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  const {
    torrents,
    categories,
    loaded,
    loadError,
    busyHashes,
    refresh,
    runAction,
    addTorrents,
  } = useTorrents({
    polling: !booting && tab === "downloads" && sheet !== "add",
  });
  const ptr = usePullToRefresh({
    enabled: !booting && sheet === null,
    onRefresh: refresh,
  });

  useScrollTopOnBoot(booting);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      refresh(),
      hydrateAppSettings().catch(() => undefined),
    ]).then(() => {
      if (!cancelled) setBooting(false);
    });
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    if (booting) return;
    const onScroll = () => setCompact(pageScrollTop() > COMPACT_SCROLL_Y);
    document.addEventListener("scroll", onScroll, {
      passive: true,
      capture: true,
    });
    return () => document.removeEventListener("scroll", onScroll, true);
  }, [booting]);

  const counts = useMemo(() => countByStatus(torrents), [torrents]);
  const visibleTorrents = useMemo(
    () =>
      sortTorrents(filterTorrents(torrents, statusFilter), sortKey, sortDir),
    [torrents, statusFilter, sortKey, sortDir]
  );
  // Batch actions must never reach a torrent the user cannot see.
  const selected = useMemo(
    () =>
      new Set(
        visibleTorrents
          .map((torrent) => torrent.hash)
          .filter((hash) => picked.has(hash))
      ),
    [picked, visibleTorrents]
  );

  const handleAction = useCallback(
    async (hashes: string[], action: TorrentAction) => {
      try {
        await runAction(hashes, action);
      } catch (err) {
        showToast(errorText(err, t, "app.actionFailed"), true);
      }
    },
    [runAction, showToast, t]
  );

  const toggleSelect = useCallback((hash: string) => {
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(hash)) next.add(hash);
      return next;
    });
  }, []);

  function changeTab(next: AppTab) {
    resetPageScroll();
    if (next === tab) return;
    setTab(next);
    setCompact(false);
    setSelectionMode(false);
    setPicked(NO_SELECTION);
    if (next === "downloads") void refresh();
  }

  function pickSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setSortKey(key);
    setSortDir("asc");
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    // Mouse drags select text, so only touch and pen can swipe between tabs.
    const target = event.target as Element;
    swipeStart.current =
      event.pointerType === "mouse" ||
      target.closest("input, textarea, select, .filter-chips")
        ? null
        : { x: event.clientX, y: event.clientY };
    ptr.handlers.onPointerDown(event);
  }

  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (start && sheet === null) {
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (Math.abs(dx) >= TAB_SWIPE_PX && Math.abs(dx) >= Math.abs(dy) * 1.4) {
        changeTab(dx < 0 ? "rss" : "downloads");
      }
    }
    ptr.handlers.onPointerUp();
  }

  function onPointerCancel() {
    swipeStart.current = null;
    ptr.handlers.onPointerCancel();
  }

  async function handleQuickAdd() {
    if (quickBusy) return;
    setQuickBusy(true);
    try {
      const text = await readClipboardText();
      if (!text) {
        showToast(
          t(text === null ? "add.clipboardFailed" : "add.clipboardEmpty"),
          true
        );
        return;
      }
      const links = extractTorrentLinks(text);
      if (links.length === 0) {
        showToast(t("quickAdd.noLink"), true);
        return;
      }
      await addTorrents(links.join("\n"), readQuickAddCategory());
      showToast(t("quickAdd.success"));
    } catch (err) {
      showToast(errorText(err, t, "add.failed"), true);
    } finally {
      setQuickBusy(false);
    }
  }

  const headerTools = (
    <div className="header-tools">
      {hideLogout ? null : <LogoutButton />}
      <IconButton
        label={t("settings.title")}
        onClick={() => setSheet("settings")}
      >
        <SettingsIcon />
      </IconButton>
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

  const selecting = selectionMode && tab === "downloads";
  const loadErrorText = loadError
    ? errorText(loadError, t, "app.refreshFailed")
    : null;

  function renderContent() {
    if (!online && torrents.length === 0) {
      return <OfflineState onRetry={() => void refresh()} />;
    }
    if (tab === "rss") {
      return (
        <RssPanel
          categories={categories}
          onAddTorrent={addTorrents}
          showToast={showToast}
        />
      );
    }
    if (!loaded && loadErrorText) {
      return (
        <ErrorState
          title={t("app.refreshFailed")}
          hint={loadErrorText}
          onRetry={() => void refresh()}
        />
      );
    }
    return (
      <>
        <ListToolbar
          sortKey={sortKey}
          sortDir={sortDir}
          statusFilter={statusFilter}
          counts={counts}
          selectionMode={selectionMode}
          busy={busyHashes.size > 0}
          onSortPick={pickSort}
          onStatusFilterChange={(next) => {
            setStatusFilter(next);
            setPicked(NO_SELECTION);
          }}
          onToggleSelectionMode={() => {
            setSelectionMode((prev) => !prev);
            setPicked(NO_SELECTION);
          }}
          onRemoveCompleted={() =>
            void handleAction(
              filterTorrents(torrents, "completed").map(({ hash }) => hash),
              { type: "delete", deleteFiles: false }
            )
          }
        />
        <TorrentList
          torrents={visibleTorrents}
          categories={categories}
          busyHashes={busyHashes}
          selected={selected}
          selectionMode={selectionMode}
          filterActive={statusFilter !== "all"}
          onToggleSelect={toggleSelect}
          onAction={handleAction}
        />
      </>
    );
  }

  return (
    <>
      {headerTools}
      <main
        className="shell shell--app"
        onPointerDown={onPointerDown}
        onPointerMove={ptr.handlers.onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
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
          className={`ptr${ptr.active ? " ptr--active" : ""}${
            ptr.refreshing ? " ptr--refreshing" : ""
          }${ptr.armed ? " ptr--armed" : ""}`}
          style={{ height: ptr.refreshing ? 48 : ptr.pull }}
          aria-hidden={!ptr.active}
        >
          <span className="ptr__inner">
            <span className="ptr__icon" aria-hidden="true">
              <RefreshIcon size={18} />
            </span>
            <span className="ptr__label">
              {ptr.refreshing
                ? t("app.refreshing")
                : ptr.armed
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

        {online && loaded && loadErrorText ? (
          <p className="error" role="alert">
            {loadErrorText}
          </p>
        ) : null}

        <div className={`tab-panel tab-panel--${tab}`} key={tab}>
          {renderContent()}
        </div>
      </main>

      {tab === "downloads" && online && !selecting ? (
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
          <AddTorrentFab onOpen={() => setSheet("add")} />
        </>
      ) : null}

      {selecting ? (
        <BatchBar
          selectedCount={selected.size}
          totalCount={visibleTorrents.length}
          busy={busyHashes.size > 0}
          onSelectAll={() =>
            setPicked(new Set(visibleTorrents.map(({ hash }) => hash)))
          }
          onClear={() => setPicked(NO_SELECTION)}
          onAction={(action) => void handleAction([...selected], action)}
        />
      ) : null}

      <TabBar tab={tab} onTabChange={changeTab} />

      {/* Always mounted: screen readers announce changes to a live region, not new ones. */}
      <div className="app-toast-region" role="status">
        {toast ? (
          <p className={`app-toast${toast.error ? " app-toast--error" : ""}`}>
            {toast.text}
          </p>
        ) : null}
      </div>

      {sheet === "add" ? (
        <Sheet title={t("add.title")} onClose={() => setSheet(null)}>
          <AddTorrentForm
            categories={categories}
            onSuccess={() => {
              setSheet(null);
              showToast(t("quickAdd.success"));
            }}
            onSubmit={addTorrents}
          />
        </Sheet>
      ) : null}

      {sheet === "settings" ? (
        <Sheet title={t("settings.title")} onClose={() => setSheet(null)}>
          <SettingsPanel categories={categories} />
        </Sheet>
      ) : null}
    </>
  );
}
