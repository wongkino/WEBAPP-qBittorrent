"use client";

import { memo, useState } from "react";
import { CategorySelect } from "@/components/torrent/CategorySelect";
import type { TorrentAction } from "@/components/shell/useTorrents";
import { IconButton } from "@/components/ui/IconButton";
import { useI18n } from "@/components/ui/I18nProvider";
import {
  ChevronRightIcon,
  DeleteFilesIcon,
  PauseIcon,
  RemoveIcon,
  ResumeIcon,
} from "@/components/ui/icons";
import type { Torrent } from "@/lib/core/types";
import {
  formatBytes,
  formatEta,
  formatProgress,
  formatSpeed,
  isPausedState,
  stateLabel,
  torrentTone,
} from "@/lib/ui/format";

type Props = {
  torrent: Torrent;
  categories: string[];
  busy: boolean;
  selected: boolean;
  selectionMode: boolean;
  onToggleSelect: (hash: string) => void;
  onAction: (hashes: string[], action: TorrentAction) => void;
};

/** Memoized: polling replaces the list every few seconds, but few rows change. */
export const TorrentRow = memo(function TorrentRow({
  torrent,
  categories,
  busy,
  selected,
  selectionMode,
  onToggleSelect,
  onAction,
}: Props) {
  const { t, locale } = useI18n();
  const [open, setOpen] = useState(false);
  const { hash, name } = torrent;
  const paused = isPausedState(torrent.state);
  const tone = torrentTone(torrent);
  const progress = formatProgress(torrent.progress);
  const expanded = open && !selectionMode;
  const moving = torrent.dlspeed > 0 || torrent.upspeed > 0;

  const facts = [
    tone === "done" ? null : progress,
    torrent.size > 0 ? formatBytes(torrent.size) : null,
    torrent.category || null,
  ].filter((fact) => fact !== null);

  const categoryOptions =
    torrent.category && !categories.includes(torrent.category)
      ? [...categories, torrent.category].sort((a, b) =>
          a.localeCompare(b, locale)
        )
      : categories;

  return (
    <article
      className={`list-row${selected ? " list-row--selected" : ""}${
        expanded ? " list-row--open" : ""
      }`}
    >
      <div className="list-row__main">
        {selectionMode ? (
          <label className="list-row__check">
            <input
              type="checkbox"
              checked={selected}
              disabled={busy}
              aria-label={name}
              onChange={() => onToggleSelect(hash)}
            />
          </label>
        ) : null}

        <button
          type="button"
          className="list-row__toggle"
          disabled={selectionMode && busy}
          // The checkbox already covers keyboard and screen readers in selection mode.
          tabIndex={selectionMode ? -1 : undefined}
          aria-expanded={selectionMode ? undefined : open}
          onClick={() =>
            selectionMode ? onToggleSelect(hash) : setOpen((prev) => !prev)
          }
        >
          <span className="list-row__body">
            <span className="list-row__title" title={name}>
              {name}
            </span>
            <span className="list-row__subtitle">
              <span className={`list-row__state list-row__state--${tone}`}>
                {stateLabel(torrent.state, locale)}
              </span>
              {facts.map((fact) => ` · ${fact}`)}
            </span>
            {moving ? (
              <span className="list-row__meta">
                {tone === "done" ? null : (
                  <span>↓ {formatSpeed(torrent.dlspeed)}</span>
                )}
                <span>↑ {formatSpeed(torrent.upspeed)}</span>
                {torrent.dlspeed > 0 ? (
                  <span>ETA {formatEta(torrent.eta)}</span>
                ) : null}
              </span>
            ) : null}
            {tone === "done" ? null : (
              <span className={`progress progress--${tone}`} aria-hidden="true">
                <span className="progress__bar" style={{ width: progress }} />
              </span>
            )}
          </span>
          {selectionMode ? null : (
            <span
              className={`list-row__chevron${
                open ? " list-row__chevron--open" : ""
              }`}
              aria-hidden="true"
            >
              <ChevronRightIcon size={16} />
            </span>
          )}
        </button>

        {selectionMode ? null : (
          <IconButton
            label={paused ? t("torrent.resume") : t("torrent.pause")}
            disabled={busy}
            onClick={() =>
              onAction([hash], { type: paused ? "resume" : "pause" })
            }
          >
            {paused ? <ResumeIcon size={16} /> : <PauseIcon size={16} />}
          </IconButton>
        )}
      </div>

      {expanded ? (
        <div className="list-row__detail">
          <div className="list-row__category">
            <label className="list-row__category-label" htmlFor={`cat-${hash}`}>
              {t("torrent.category")}
            </label>
            <CategorySelect
              id={`cat-${hash}`}
              value={torrent.category}
              categories={categoryOptions}
              disabled={busy}
              emptyLabel={t("add.noCategory")}
              onChange={(category) =>
                onAction([hash], { type: "category", category })
              }
            />
          </div>
          <div className="list-row__actions">
            <button
              type="button"
              className="btn btn--sm"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t("torrent.confirmRemove", { name }))) {
                  onAction([hash], { type: "delete", deleteFiles: false });
                }
              }}
            >
              <RemoveIcon size={16} />
              <span>{t("torrent.remove")}</span>
            </button>
            <button
              type="button"
              className="btn btn--sm btn--danger"
              disabled={busy}
              onClick={() => {
                if (window.confirm(t("torrent.confirmDelete", { name }))) {
                  onAction([hash], { type: "delete", deleteFiles: true });
                }
              }}
            >
              <DeleteFilesIcon size={16} />
              <span>{t("torrent.deleteFiles")}</span>
            </button>
          </div>
        </div>
      ) : null}
    </article>
  );
});
