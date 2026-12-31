"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/ui/I18nProvider";
import {
  BatchDoneIcon,
  BatchOpenIcon,
  RemoveIcon,
  SortAscIcon,
  SortDescIcon,
} from "@/components/ui/icons";
import type { SortDir, SortKey } from "@/lib/core/types";
import { STATUS_FILTERS, type StatusFilter } from "@/lib/ui/format";

const SORT_KEYS: SortKey[] = ["added_on", "name", "progress", "size", "eta"];

type Props = {
  sortKey: SortKey;
  sortDir: SortDir;
  statusFilter: StatusFilter;
  counts: Record<StatusFilter, number>;
  selectionMode: boolean;
  busy: boolean;
  onSortPick: (key: SortKey) => void;
  onStatusFilterChange: (filter: StatusFilter) => void;
  onToggleSelectionMode: () => void;
  onRemoveCompleted: () => void;
};

export function ListToolbar({
  sortKey,
  sortDir,
  statusFilter,
  counts,
  selectionMode,
  busy,
  onSortPick,
  onStatusFilterChange,
  onToggleSelectionMode,
  onRemoveCompleted,
}: Props) {
  const { t } = useI18n();
  const [sortOpen, setSortOpen] = useState(false);
  const sortRef = useRef<HTMLDivElement>(null);
  const sortTriggerRef = useRef<HTMLButtonElement>(null);
  const DirectionIcon = sortDir === "desc" ? SortDescIcon : SortAscIcon;

  useEffect(() => {
    if (!sortOpen) return;
    function onPointerDown(event: PointerEvent) {
      if (!sortRef.current?.contains(event.target as Node)) setSortOpen(false);
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      setSortOpen(false);
      sortTriggerRef.current?.focus();
    }
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [sortOpen]);

  return (
    <div className="toolbar">
      <div className="filter-chips" role="group" aria-label={t("filter.label")}>
        {STATUS_FILTERS.map((filter) => {
          const active = statusFilter === filter;
          return (
            <button
              key={filter}
              type="button"
              aria-pressed={active}
              className={`filter-chip${active ? " filter-chip--active" : ""}`}
              onClick={() => onStatusFilterChange(filter)}
            >
              {t(`filter.${filter}`)}
              <span className="filter-chip__count">{counts[filter]}</span>
            </button>
          );
        })}
      </div>

      <div className="toolbar__actions">
        {counts.completed > 0 && !selectionMode ? (
          <button
            type="button"
            className="btn btn--sm toolbar__button"
            disabled={busy}
            onClick={() => {
              if (
                window.confirm(
                  t("completed.confirmRemove", { count: counts.completed })
                )
              ) {
                onRemoveCompleted();
              }
            }}
          >
            <RemoveIcon size={16} />
            <span>{t("completed.remove")}</span>
          </button>
        ) : null}

        <div className="toolbar__sort" ref={sortRef}>
          <button
            ref={sortTriggerRef}
            type="button"
            className="btn btn--sm toolbar__button"
            aria-expanded={sortOpen}
            aria-label={`${t("sort.label")} ${t(`sort.${sortKey}`)} ${t(
              `sort.${sortDir}`
            )}`}
            onClick={() => setSortOpen((prev) => !prev)}
          >
            <span>{t(`sort.${sortKey}`)}</span>
            <DirectionIcon size={16} />
          </button>
          {sortOpen ? (
            <ul className="toolbar__sort-menu">
              {SORT_KEYS.map((key) => {
                const active = key === sortKey;
                return (
                  <li key={key}>
                    <button
                      type="button"
                      aria-pressed={active}
                      className={`toolbar__sort-item${
                        active ? " toolbar__sort-item--active" : ""
                      }`}
                      onClick={() => {
                        onSortPick(key);
                        if (!active) setSortOpen(false);
                      }}
                    >
                      <span>{t(`sort.${key}`)}</span>
                      {active ? <DirectionIcon size={16} /> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : null}
        </div>

        <button
          type="button"
          className="btn btn--sm toolbar__button"
          aria-pressed={selectionMode}
          onClick={onToggleSelectionMode}
        >
          {selectionMode ? (
            <BatchDoneIcon size={16} />
          ) : (
            <BatchOpenIcon size={16} />
          )}
          <span>{selectionMode ? t("batch.done") : t("batch.open")}</span>
        </button>
      </div>
    </div>
  );
}
