"use client";

import { useState, type FormEvent } from "react";
import { CategorySelect } from "@/components/torrent/CategorySelect";
import { useI18n } from "@/components/ui/I18nProvider";
import { AddIcon, PasteIcon } from "@/components/ui/icons";
import { errorText } from "@/lib/api/errors";
import { readClipboardText } from "@/lib/ui/clipboard";
import { hasTorrentSource } from "@/lib/ui/quick-add";

type Props = {
  categories: string[];
  onSubmit: (urls: string, category: string) => Promise<void>;
  onSuccess?: () => void;
};

export function AddTorrentForm({ categories, onSubmit, onSuccess }: Props) {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const [category, setCategory] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePaste() {
    setPasting(true);
    setError(null);
    const text = await readClipboardText();
    if (text) setValue(text);
    else setError(t(text === null ? "add.clipboardFailed" : "add.clipboardEmpty"));
    setPasting(false);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const urls = value.trim();
    if (!urls) return;
    if (!hasTorrentSource(urls)) {
      setError(t("add.noLink"));
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(urls, category);
      setValue("");
      onSuccess?.();
    } catch (err) {
      setError(errorText(err, t, "add.failed"));
    } finally {
      setSubmitting(false);
    }
  }

  const busy = submitting || pasting;
  const submitLabel = submitting ? t("add.submitting") : t("add.submit");
  const pasteLabel = pasting ? t("add.pasting") : t("add.paste");

  return (
    <form className="add-form add-form--sheet" onSubmit={(event) => void handleSubmit(event)}>
      <div className="add-form__header">
        <label className="add-form__label" htmlFor="torrent-url">
          {t("add.urls")}
        </label>
        <button
          type="button"
          className="btn btn--sm toolbar__button"
          disabled={busy}
          onClick={() => void handlePaste()}
        >
          <PasteIcon size={16} />
          <span>{pasteLabel}</span>
        </button>
      </div>
      <textarea
        id="torrent-url"
        className="add-form__input"
        rows={4}
        placeholder={t("add.placeholder")}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        disabled={busy}
        autoFocus
      />
      <label className="add-form__label" htmlFor="torrent-category">
        {t("add.category")}
      </label>
      <CategorySelect
        id="torrent-category"
        value={category}
        categories={categories}
        disabled={busy}
        emptyLabel={
          categories.length ? t("add.noCategory") : t("add.noCategoriesYet")
        }
        onChange={setCategory}
      />
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        className="btn btn--primary add-form__submit"
        disabled={busy || !value.trim()}
      >
        <AddIcon />
        <span>{submitLabel}</span>
      </button>
    </form>
  );
}
