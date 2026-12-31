"use client";

import { EmptyState } from "@/components/state/EmptyState";
import { TorrentRow } from "@/components/torrent/TorrentRow";
import type { TorrentAction } from "@/components/shell/useTorrents";
import { useI18n } from "@/components/ui/I18nProvider";
import { InboxIcon } from "@/components/ui/icons";
import type { Torrent } from "@/lib/core/types";

type Props = {
  torrents: Torrent[];
  categories: string[];
  busyHashes: ReadonlySet<string>;
  selected: ReadonlySet<string>;
  selectionMode: boolean;
  filterActive: boolean;
  onToggleSelect: (hash: string) => void;
  onAction: (hashes: string[], action: TorrentAction) => void;
};

export function TorrentList({
  torrents,
  categories,
  busyHashes,
  selected,
  selectionMode,
  filterActive,
  onToggleSelect,
  onAction,
}: Props) {
  const { t } = useI18n();

  if (torrents.length === 0) {
    return (
      <EmptyState
        icon={<InboxIcon size={28} />}
        title={filterActive ? t("list.emptyFiltered") : t("list.empty")}
        hint={filterActive ? undefined : t("list.emptyHint")}
      />
    );
  }

  return (
    <div className="inset-group torrent-list">
      {torrents.map((torrent) => (
        <TorrentRow
          key={torrent.hash}
          torrent={torrent}
          categories={categories}
          busy={busyHashes.has(torrent.hash)}
          selected={selected.has(torrent.hash)}
          selectionMode={selectionMode}
          onToggleSelect={onToggleSelect}
          onAction={onAction}
        />
      ))}
    </div>
  );
}
