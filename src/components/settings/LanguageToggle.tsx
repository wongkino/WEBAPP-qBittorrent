"use client";

import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/components/ui/I18nProvider";
import {
  LOCALES,
  LOCALE_NATIVE_LABEL,
  LOCALE_SHORT_LABEL,
  type Locale,
} from "@/lib/ui/i18n";

/** Language button with a menu below it, aligned to the button's right edge. */
export function LanguageToggle() {
  const { t, locale, setLocale } = useI18n();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const ac = new AbortController();
    const { signal } = ac;

    document.addEventListener(
      "pointerdown",
      (event) => {
        if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
      },
      { signal }
    );
    document.addEventListener(
      "keydown",
      (event) => {
        if (event.key !== "Escape") return;
        setOpen(false);
        buttonRef.current?.focus();
      },
      { signal }
    );
    return () => ac.abort();
  }, [open]);

  function choose(next: Locale) {
    if (next !== locale) setLocale(next);
    setOpen(false);
    buttonRef.current?.focus();
  }

  const label = `${t("settings.language")}: ${LOCALE_NATIVE_LABEL[locale]}`;

  return (
    <div className="lang-menu" ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="btn btn--icon btn--sm"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={label}
        aria-expanded={open}
        title={label}
      >
        <span className="btn--lang__label">{LOCALE_SHORT_LABEL[locale]}</span>
      </button>
      {open ? (
        <ul className="lang-menu__list">
          {LOCALES.map((item) => (
            <li key={item}>
              <button
                type="button"
                lang={item}
                className={`lang-menu__option${
                  item === locale ? " lang-menu__option--active" : ""
                }`}
                aria-label={LOCALE_NATIVE_LABEL[item]}
                aria-pressed={item === locale}
                title={LOCALE_NATIVE_LABEL[item]}
                onClick={() => choose(item)}
              >
                {LOCALE_SHORT_LABEL[item]}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
