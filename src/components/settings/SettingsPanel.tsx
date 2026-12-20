"use client";

import { useEffect, useState } from "react";
import { CategorySelect } from "@/components/torrent/CategorySelect";
import { useI18n } from "@/components/ui/I18nProvider";
import {
  LOCALES,
  LOCALE_NATIVE_LABEL,
  type Locale,
} from "@/lib/ui/i18n";
import { APP_SETTINGS_EVENT } from "@/lib/ui/app-settings";
import {
  readQuickAddCategory,
  writeQuickAddCategory,
} from "@/lib/ui/quick-add";
import {
  applyTheme,
  resolveInitialTheme,
  type AppTheme,
} from "@/lib/ui/theme";

type Props = {
  categories: string[];
};

export function SettingsPanel({ categories }: Props) {
  const { t, locale, setLocale } = useI18n();
  const [theme, setTheme] = useState<AppTheme>(resolveInitialTheme);
  const [quickCategory, setQuickCategory] = useState(readQuickAddCategory);

  useEffect(() => {
    const sync = () => {
      setTheme(resolveInitialTheme());
      setQuickCategory(readQuickAddCategory());
    };
    window.addEventListener(APP_SETTINGS_EVENT, sync);
    return () => window.removeEventListener(APP_SETTINGS_EVENT, sync);
  }, []);

  function chooseTheme(next: AppTheme) {
    setTheme(next);
    applyTheme(next);
  }

  function chooseCategory(next: string) {
    setQuickCategory(next);
    writeQuickAddCategory(next);
  }

  const categoryOptions =
    quickCategory && !categories.includes(quickCategory)
      ? [quickCategory, ...categories]
      : categories;

  return (
    <div className="settings-panel">
      <section className="settings-group">
        <p className="settings-group__header">{t("settings.appearance")}</p>
        <div className="settings-group__card">
          <label className="settings-row">
            <span>{t("settings.theme")}</span>
            <select
              className="select select--inline"
              value={theme}
              onChange={(event) =>
                chooseTheme(event.target.value === "light" ? "light" : "dark")
              }
            >
              <option value="light">{t("theme.toLight")}</option>
              <option value="dark">{t("theme.toDark")}</option>
            </select>
          </label>
          <label className="settings-row">
            <span>{t("settings.language")}</span>
            <select
              className="select select--inline"
              value={locale}
              onChange={(event) => setLocale(event.target.value as Locale)}
            >
              {LOCALES.map((item) => (
                <option key={item} value={item}>
                  {LOCALE_NATIVE_LABEL[item]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

      <section className="settings-group">
        <p className="settings-group__header">{t("settings.quickAdd")}</p>
        <div className="settings-group__card">
          <label className="settings-row">
            <span>{t("settings.quickAddCategory")}</span>
            <CategorySelect
              value={quickCategory}
              categories={categoryOptions}
              emptyLabel={
                categoryOptions.length
                  ? t("add.noCategory")
                  : t("add.noCategoriesYet")
              }
              onChange={chooseCategory}
            />
          </label>
        </div>
      </section>
    </div>
  );
}
