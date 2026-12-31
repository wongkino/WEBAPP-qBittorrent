import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { isLocale, type Locale } from "@/lib/ui/i18n";
import type { AppTheme } from "@/lib/ui/theme";

export type AppSettings = {
  locale: Locale | null;
  theme: AppTheme | null;
  quickAddCategory: string;
};

export type AppSettingsPatch = {
  locale?: Locale | null;
  theme?: AppTheme | null;
  quickAddCategory?: string;
};

const EMPTY_SETTINGS: AppSettings = {
  locale: null,
  theme: null,
  quickAddCategory: "",
};

let writeChain: Promise<unknown> = Promise.resolve();

function settingsPath() {
  const fromEnv = process.env.SETTINGS_PATH?.trim();
  if (fromEnv) return fromEnv;
  return path.join(process.cwd(), "data", "settings.json");
}

function asTheme(value: unknown): AppTheme | null {
  return value === "light" || value === "dark" ? value : null;
}

function normalize(raw: unknown): AppSettings {
  if (!raw || typeof raw !== "object") return { ...EMPTY_SETTINGS };
  const data = raw as Record<string, unknown>;
  return {
    locale: isLocale(typeof data.locale === "string" ? data.locale : null)
      ? (data.locale as Locale)
      : null,
    theme: asTheme(data.theme),
    quickAddCategory:
      typeof data.quickAddCategory === "string"
        ? data.quickAddCategory.trim()
        : "",
  };
}

export async function readAppSettings(): Promise<{
  settings: AppSettings;
  persisted: boolean;
}> {
  try {
    const raw = await readFile(
      /*turbopackIgnore: true*/ settingsPath(),
      "utf8"
    );
    return { settings: normalize(JSON.parse(raw) as unknown), persisted: true };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    if (code === "ENOENT") {
      return { settings: { ...EMPTY_SETTINGS }, persisted: false };
    }
    // A damaged file would otherwise fail every later read and write.
    if (err instanceof SyntaxError) {
      console.error("Ignoring unreadable settings file", err);
      return { settings: { ...EMPTY_SETTINGS }, persisted: false };
    }
    throw err;
  }
}

async function writeAppSettingsNow(
  patch: AppSettingsPatch
): Promise<AppSettings> {
  const current = await readAppSettings();
  const next: AppSettings = {
    locale: patch.locale === undefined ? current.settings.locale : patch.locale,
    theme: patch.theme === undefined ? current.settings.theme : patch.theme,
    quickAddCategory:
      patch.quickAddCategory === undefined
        ? current.settings.quickAddCategory
        : patch.quickAddCategory.trim(),
  };

  const file = settingsPath();
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await writeFile(tmp, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  await rename(tmp, file);
  return next;
}

export function writeAppSettings(
  patch: AppSettingsPatch
): Promise<AppSettings> {
  const run = writeChain.then(() => writeAppSettingsNow(patch));
  writeChain = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function parseSettingsPatch(body: unknown): AppSettingsPatch | null {
  if (!body || typeof body !== "object") return null;
  const data = body as Record<string, unknown>;
  const patch: AppSettingsPatch = {};

  if ("locale" in data) {
    if (data.locale === null) patch.locale = null;
    else if (typeof data.locale === "string" && isLocale(data.locale)) {
      patch.locale = data.locale;
    } else return null;
  }

  if ("theme" in data) {
    if (data.theme === null) patch.theme = null;
    else if (data.theme === "light" || data.theme === "dark") {
      patch.theme = data.theme;
    } else return null;
  }

  if ("quickAddCategory" in data) {
    if (typeof data.quickAddCategory !== "string") return null;
    patch.quickAddCategory = data.quickAddCategory;
  }

  return patch;
}
