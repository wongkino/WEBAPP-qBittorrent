"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LanguageToggle } from "@/components/settings/LanguageToggle";
import { ThemeToggle } from "@/components/settings/ThemeToggle";
import { AppMark } from "@/components/ui/AppMark";
import { useI18n } from "@/components/ui/I18nProvider";
import type { MessageKey } from "@/lib/ui/i18n";

type Mode = "oidc" | "password" | "setup";

const HINT_KEYS: Record<Mode, MessageKey> = {
  oidc: "auth.loginHint",
  password: "auth.passwordHint",
  setup: "auth.setupHint",
};

const ERROR_KEYS = new Map<string, MessageKey>([
  ["denied", "auth.errorDenied"],
  ["failed", "auth.errorFailed"],
  ["forbidden", "auth.errorForbidden"],
  ["unconfigured", "auth.errorUnconfigured"],
]);

/** Error code the OIDC callback left in the URL. */
function readRedirectError(): MessageKey | null {
  const code = new URLSearchParams(window.location.search).get("auth_error");
  return code ? (ERROR_KEYS.get(code) ?? null) : null;
}

/** Rendered only after the session check, so `window` is always available. */
export function LoginScreen({
  mode,
  onSuccess,
}: {
  mode: Mode;
  onSuccess?: () => void;
}) {
  const { t } = useI18n();
  const [error, setError] = useState<MessageKey | null>(readRedirectError);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (!url.searchParams.has("auth_error")) return;
    url.searchParams.delete("auth_error");
    window.history.replaceState(
      null,
      "",
      `${url.pathname}${url.search}${url.hash}`
    );
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      if (res.ok) {
        onSuccess?.();
        return;
      }
      setError(res.status === 401 ? "auth.passwordFailed" : "auth.errorFailed");
    } catch {
      setError("error.network");
    }
    setBusy(false);
  }

  return (
    <>
      <div className="header-tools">
        <ThemeToggle className="btn btn--icon btn--sm" />
        <LanguageToggle />
      </div>
      <main className="login">
        <div className="login__card">
          <h1 className="title">
            <AppMark />
            qBittorrent
          </h1>
          <p className="login__hint">{t(HINT_KEYS[mode])}</p>
          {error ? (
            <p className="login__error" role="alert">
              {t(error)}
            </p>
          ) : null}
          {mode === "oidc" ? (
            <a className="btn btn--primary login__action" href="/api/auth/login">
              {t("auth.loginAction")}
            </a>
          ) : null}
          {mode === "password" ? (
            <form
              className="login__form"
              onSubmit={(event) => void handleSubmit(event)}
            >
              <label className="login__field">
                <span>{t("auth.username")}</span>
                <input
                  className="input"
                  name="username"
                  autoComplete="username"
                  autoCapitalize="none"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  required
                />
              </label>
              <label className="login__field">
                <span>{t("auth.password")}</span>
                <input
                  className="input"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                />
              </label>
              <button
                type="submit"
                className="btn btn--primary login__action"
                disabled={busy}
              >
                {t("auth.passwordSubmit")}
              </button>
            </form>
          ) : null}
        </div>
      </main>
    </>
  );
}
