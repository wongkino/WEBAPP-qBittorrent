"use client";

import { useI18n } from "@/components/ui/I18nProvider";
import {
  DeleteFilesIcon,
  PauseIcon,
  RemoveIcon,
  ResumeIcon,
} from "@/components/ui/icons";
import type { TorrentAction } from "@/components/shell/useTorrents";

type Props = {
  selectedCount: number;
  totalCount: number;
  busy: boolean;
  onSelectAll: () => void;
  onClear: () => void;
  onAction: (action: TorrentAction) => void;
};

/** Actions for the selected torrents, within thumb reach above the tab bar. */
export function BatchBar({
  selectedCount,
  totalCount,
  busy,
  onSelectAll,
  onClear,
  onAction,
}: Props) {
  const { t } = useI18n();
  const disabled = busy || selectedCount === 0;
  const allSelected = totalCount > 0 && selectedCount === totalCount;

  return (
    <section className="batch-bar" aria-label={t("batch.open")}>
      <div className="batch-bar__head">
        <span role="status">
          {t("batch.selected", { selected: selectedCount, total: totalCount })}
        </span>
        <button
          type="button"
          className="batch-bar__link"
          disabled={busy || totalCount === 0}
          onClick={allSelected ? onClear : onSelectAll}
        >
          {allSelected ? t("batch.clear") : t("batch.selectAll")}
        </button>
      </div>
      <div className="batch-bar__actions">
        <button
          type="button"
          className="batch-bar__action"
          disabled={disabled}
          onClick={() => onAction({ type: "pause" })}
        >
          <PauseIcon size={20} />
          <span>{t("batch.pause")}</span>
        </button>
        <button
          type="button"
          className="batch-bar__action"
          disabled={disabled}
          onClick={() => onAction({ type: "resume" })}
        >
          <ResumeIcon size={20} />
          <span>{t("batch.resume")}</span>
        </button>
        <button
          type="button"
          className="batch-bar__action"
          disabled={disabled}
          onClick={() => {
            if (
              window.confirm(t("batch.confirmRemove", { count: selectedCount }))
            ) {
              onAction({ type: "delete", deleteFiles: false });
            }
          }}
        >
          <RemoveIcon size={20} />
          <span>{t("batch.remove")}</span>
        </button>
        <button
          type="button"
          className="batch-bar__action batch-bar__action--danger"
          disabled={disabled}
          onClick={() => {
            if (
              window.confirm(t("batch.confirmDelete", { count: selectedCount }))
            ) {
              onAction({ type: "delete", deleteFiles: true });
            }
          }}
        >
          <DeleteFilesIcon size={20} />
          <span>{t("batch.deleteFiles")}</span>
        </button>
      </div>
    </section>
  );
}
