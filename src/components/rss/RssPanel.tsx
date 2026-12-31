"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import type { ShowToast } from "@/components/shell/useToast";
import { EmptyState } from "@/components/state/EmptyState";
import { ErrorState } from "@/components/state/ErrorState";
import { LoadingState } from "@/components/state/LoadingState";
import { CategorySelect } from "@/components/torrent/CategorySelect";
import { useI18n } from "@/components/ui/I18nProvider";
import { IconButton } from "@/components/ui/IconButton";
import {
  AddIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  DownloadIcon,
  InboxIcon,
  RefreshIcon,
  RemoveIcon,
} from "@/components/ui/icons";
import {
  addRssFeed,
  fetchRssFeeds,
  markRssRead,
  refreshRssFeed,
  removeRssFeed,
} from "@/lib/api/client";
import { errorText } from "@/lib/api/errors";
import type { RssArticle, RssFeed } from "@/lib/core/types";
import { formatFeedDate } from "@/lib/ui/format";
import type { MessageKey } from "@/lib/ui/i18n";
import { resetPageScroll } from "@/lib/ui/page-scroll";

/** qBittorrent fetches feeds in the background; check again while one is loading. */
const FEED_LOADING_POLL_MS = 2500;

type Props = {
  categories: string[];
  onAddTorrent: (urls: string, category: string) => Promise<void>;
  showToast: ShowToast;
};

export function RssPanel({ categories, onAddTorrent, showToast }: Props) {
  const { t, locale } = useI18n();
  /** null until the first successful load. */
  const [feeds, setFeeds] = useState<RssFeed[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [pushed, setPushed] = useState(false);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const lastIssued = useRef(0);

  const selected =
    feeds?.find((feed) => feed.path === selectedPath) ?? feeds?.[0] ?? null;

  /** Never rejects. The current list stays on screen while a new one loads. */
  const load = useCallback(() => {
    const id = ++lastIssued.current;
    return fetchRssFeeds().then(
      ({ feeds: next }) => {
        if (id !== lastIssued.current) return;
        setFeeds(next);
        setLoadError(null);
      },
      (err: unknown) => {
        if (id === lastIssued.current) setLoadError(err);
      }
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!feeds?.some((feed) => feed.isLoading)) return;
    const timer = window.setTimeout(() => void load(), FEED_LOADING_POLL_MS);
    return () => window.clearTimeout(timer);
  }, [feeds, load]);

  async function withBusy(action: () => Promise<void>, done?: MessageKey) {
    setBusy(true);
    try {
      await action();
      if (done) showToast(t(done));
      await load();
    } catch (err) {
      showToast(errorText(err, t, "app.actionFailed"), true);
    } finally {
      setBusy(false);
    }
  }

  function handleAddFeed(event: FormEvent) {
    event.preventDefault();
    const feedUrl = url.trim();
    if (!feedUrl) return;
    void withBusy(async () => {
      await addRssFeed(feedUrl, name.trim() || undefined);
      setUrl("");
      setName("");
    }, "rss.added");
  }

  function handleRemoveFeed(feed: RssFeed) {
    const label = feed.title || feed.path;
    if (!window.confirm(t("rss.confirmRemove", { name: label }))) return;
    void withBusy(async () => {
      await removeRssFeed(feed.path);
      setPushed(false);
    }, "rss.removed");
  }

  function handleAddArticle(feed: RssFeed, article: RssArticle) {
    void withBusy(async () => {
      await onAddTorrent(article.torrentUrl, category);
      if (article.id) {
        await markRssRead(feed.path, article.id).catch(() => undefined);
      }
    }, "rss.addedDownload");
  }

  function renderFeeds() {
    if (!feeds) {
      return loadError ? (
        <ErrorState
          title={t("rss.loadFailed")}
          hint={errorText(loadError, t, "rss.loadFailed")}
          onRetry={() => void load()}
        />
      ) : (
        <LoadingState label={t("rss.loading")} />
      );
    }
    if (!selected) {
      return (
        <EmptyState
          icon={<InboxIcon size={28} />}
          title={t("rss.empty")}
          hint={t("rss.emptyHint")}
        />
      );
    }
    return (
      <div className="rss__layout">
        <div className="rss__feeds">
          <p className="settings-group__header">{t("rss.feedsSection")}</p>
          <div className="inset-group">
            {feeds.map((feed) => {
              const unread = feed.articles.filter((a) => !a.isRead).length;
              const active = feed.path === selected.path;
              return (
                <button
                  key={feed.path}
                  type="button"
                  className={`list-row list-row--button${
                    active ? " list-row--selected" : ""
                  }`}
                  aria-current={active ? "true" : undefined}
                  onClick={() => {
                    setSelectedPath(feed.path);
                    setPushed(true);
                    resetPageScroll();
                  }}
                >
                  <span className="list-row__body">
                    <span className="list-row__title">
                      {feed.title || feed.path}
                    </span>
                    <span className="list-row__subtitle">
                      {unread}/{feed.articles.length}
                      {feed.hasError ? (
                        <span className="list-row__state--error">
                          {t("rss.errorTag")}
                        </span>
                      ) : null}
                      {feed.isLoading ? t("rss.loadingTag") : ""}
                    </span>
                  </span>
                  <span className="list-row__chevron" aria-hidden="true">
                    <ChevronRightIcon size={16} />
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="rss__detail">
          <div className="rss__detail-head">
            <button
              type="button"
              className="btn btn--sm rss__back"
              onClick={() => setPushed(false)}
            >
              <ChevronLeftIcon size={16} />
              <span>{t("rss.back")}</span>
            </button>
            <div className="rss__detail-actions">
              <IconButton
                label={t("rss.refresh")}
                disabled={busy}
                onClick={() =>
                  void withBusy(
                    () => refreshRssFeed(selected.path),
                    "rss.refreshed"
                  )
                }
              >
                <RefreshIcon />
              </IconButton>
              <IconButton
                label={t("rss.remove")}
                tone="danger"
                disabled={busy}
                onClick={() => handleRemoveFeed(selected)}
              >
                <RemoveIcon />
              </IconButton>
            </div>
          </div>

          <h2 className="rss__detail-title">
            {selected.title || selected.path}
          </h2>
          <p className="hint rss__detail-url">
            {selected.url || selected.path}
          </p>

          <p className="settings-group__header">{t("rss.articlesSection")}</p>

          {selected.articles.length === 0 ? (
            <p className="hint">{t("rss.noArticles")}</p>
          ) : (
            <ul className="inset-group rss__articles">
              {selected.articles.map((article) => (
                <li
                  key={`${selected.path}:${article.id}:${article.title}`}
                  className={`list-row${
                    article.isRead ? " list-row--read" : ""
                  }`}
                >
                  <div className="list-row__body">
                    <p className="list-row__title">
                      {article.title || t("rss.untitled")}
                    </p>
                    {article.date ? (
                      <p className="list-row__subtitle">
                        {formatFeedDate(article.date, locale)}
                      </p>
                    ) : null}
                  </div>
                  <IconButton
                    label={t("rss.join")}
                    disabled={busy || !article.torrentUrl}
                    onClick={() => handleAddArticle(selected, article)}
                  >
                    <DownloadIcon size={16} />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    );
  }

  return (
    <section className={`rss${pushed && selected ? " rss--pushed" : ""}`}>
      <form className="rss__add" onSubmit={handleAddFeed}>
        <input
          className="input"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder={t("rss.urlPlaceholder")}
          aria-label={t("rss.urlPlaceholder")}
          inputMode="url"
          autoCapitalize="off"
          disabled={busy}
        />
        <input
          className="input"
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder={t("rss.namePlaceholder")}
          aria-label={t("rss.namePlaceholder")}
          disabled={busy}
        />
        <button
          type="submit"
          className="btn btn--icon btn--primary"
          disabled={busy || !url.trim()}
          aria-label={t("rss.add")}
          title={t("rss.add")}
        >
          <AddIcon />
        </button>
      </form>

      <div className="rss__toolbar">
        <label className="rss__cat">
          <span className="hint">{t("rss.categoryOnAdd")}</span>
          <CategorySelect
            value={category}
            categories={categories}
            disabled={busy}
            emptyLabel={t("rss.noCategory")}
            onChange={setCategory}
          />
        </label>
        <IconButton
          label={t("rss.reloadList")}
          disabled={busy}
          onClick={() => void withBusy(async () => undefined)}
        >
          <RefreshIcon />
        </IconButton>
      </div>

      {feeds && loadError ? (
        <p className="error" role="alert">
          {errorText(loadError, t, "rss.loadFailed")}
        </p>
      ) : null}

      {renderFeeds()}
    </section>
  );
}
