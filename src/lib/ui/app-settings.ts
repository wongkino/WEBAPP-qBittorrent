import { fetchAppSettings, saveAppSettings } from "@/lib/api/client";
import { readStoredLocale } from "@/lib/ui/i18n";
import { setLocale } from "@/lib/ui/locale-store";
import { readQuickAddCategory, writeQuickAddCategory } from "@/lib/ui/quick-add";
import { applyTheme, readStoredTheme } from "@/lib/ui/theme";

export const APP_SETTINGS_EVENT = "tg-dl-settings";

/** Load server settings after login. Seed the server from this browser if empty. */
export async function hydrateAppSettings() {
  const remote = await fetchAppSettings();
  if (!remote.persisted) {
    await saveAppSettings({
      locale: readStoredLocale(),
      theme: readStoredTheme(),
      quickAddCategory: readQuickAddCategory(),
    });
    return;
  }

  // These values came from the server, so do not send them back.
  const local = { syncServer: false };
  if (remote.locale) setLocale(remote.locale, local);
  if (remote.theme) applyTheme(remote.theme, local);
  writeQuickAddCategory(remote.quickAddCategory, local);
  window.dispatchEvent(new Event(APP_SETTINGS_EVENT));
}
