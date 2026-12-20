import {
  fetchAppSettings,
  saveAppSettings,
  type AppSettingsPayload,
} from "@/lib/api/client";
import {
  persistLocale,
  readStoredLocale,
  type Locale,
} from "@/lib/ui/i18n";
import { readQuickAddCategory, writeQuickAddCategory } from "@/lib/ui/quick-add";
import {
  applyTheme,
  readStoredTheme,
  type AppTheme,
} from "@/lib/ui/theme";

export const APP_SETTINGS_EVENT = "tg-dl-settings";

function notifySettingsApplied() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(APP_SETTINGS_EVENT));
}

export function persistRemoteSettings(patch: {
  locale?: Locale | null;
  theme?: AppTheme | null;
  quickAddCategory?: string;
}) {
  void saveAppSettings(patch).catch(() => undefined);
}

function applyRemoteSettings(
  remote: AppSettingsPayload,
  setLocale: (locale: Locale) => void
) {
  if (remote.locale) {
    persistLocale(remote.locale);
    setLocale(remote.locale);
  }
  if (remote.theme) applyTheme(remote.theme, { syncServer: false });
  writeQuickAddCategory(remote.quickAddCategory, { syncServer: false });
  notifySettingsApplied();
}

/** Load server settings after login. Seed the server from this browser if empty. */
export async function hydrateAppSettings(
  setLocale: (locale: Locale) => void
) {
  const remote = await fetchAppSettings();
  if (remote.persisted) {
    applyRemoteSettings(remote, setLocale);
    return;
  }

  await saveAppSettings({
    locale: readStoredLocale(),
    theme: readStoredTheme(),
    quickAddCategory: readQuickAddCategory(),
  });
}
