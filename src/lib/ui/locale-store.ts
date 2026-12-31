import { persistLocale, resolveInitialLocale, type Locale } from "@/lib/ui/i18n";
import { syncSettings } from "@/lib/ui/settings-sync";

let current: Locale | null = null;
const listeners = new Set<() => void>();

export function subscribeLocale(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Saved choice, or the browser language when none was chosen. Browser only. */
export function getLocale(): Locale {
  current ??= resolveInitialLocale();
  return current;
}

export function setLocale(next: Locale, options?: { syncServer?: boolean }) {
  current = next;
  persistLocale(next);
  for (const listener of listeners) listener();
  if (options?.syncServer !== false) syncSettings({ locale: next });
}
