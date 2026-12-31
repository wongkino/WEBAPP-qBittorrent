"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { ServiceWorkerRegister } from "@/components/boot/ServiceWorkerRegister";
import { QbDashboard } from "@/components/shell/QbDashboard";
import { ErrorState } from "@/components/state/ErrorState";
import { LoadingState } from "@/components/state/LoadingState";
import { I18nProvider, useI18n } from "@/components/ui/I18nProvider";
import { setUnauthorizedHandler } from "@/lib/api/client";

type LoginMode = "oidc" | "password" | "setup";
type AuthMode = LoginMode | "dev";
type AuthStatus = "loading" | "error" | "in" | LoginMode;

const SESSION_TIMEOUT_MS = 15_000;

async function fetchSession(): Promise<{ mode: AuthMode; user: unknown }> {
  const res = await fetch("/api/auth/session", {
    cache: "no-store",
    signal: AbortSignal.timeout(SESSION_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Session check failed (${res.status})`);
  return res.json();
}

function AuthGate() {
  const { t } = useI18n();
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [devBypass, setDevBypass] = useState(false);
  const modeRef = useRef<AuthMode>("oidc");

  const checkSession = useCallback(
    () =>
      fetchSession().then(
        ({ mode, user }) => {
          modeRef.current = mode;
          setDevBypass(mode === "dev");
          setStatus(user || mode === "dev" ? "in" : mode);
        },
        // Offline or server down. This is not the same as being signed out.
        () => setStatus("error")
      ),
    []
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      if (modeRef.current !== "dev") setStatus(modeRef.current);
    });
    void checkSession();
    return () => setUnauthorizedHandler(null);
  }, [checkSession]);

  if (status === "in") return <QbDashboard hideLogout={devBypass} />;
  if (status === "loading" || status === "error") {
    return (
      <main className="shell shell--app">
        {status === "loading" ? (
          <LoadingState />
        ) : (
          <ErrorState
            title={t("error.network")}
            onRetry={() => {
              setStatus("loading");
              void checkSession();
            }}
          />
        )}
      </main>
    );
  }
  return <LoginScreen mode={status} onSuccess={() => setStatus("in")} />;
}

export function WebApp() {
  return (
    <I18nProvider>
      <ServiceWorkerRegister />
      <AuthGate />
    </I18nProvider>
  );
}
