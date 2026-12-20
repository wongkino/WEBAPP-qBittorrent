"use client";

import { useEffect, useRef, useState } from "react";
import { LoginScreen } from "@/components/auth/LoginScreen";
import { ServiceWorkerRegister } from "@/components/boot/ServiceWorkerRegister";
import { QbDashboard } from "@/components/shell/QbDashboard";
import { LoadingState } from "@/components/state/LoadingState";
import { I18nProvider } from "@/components/ui/I18nProvider";
import { setUnauthorizedHandler } from "@/lib/api/client";

type AuthStatus = "loading" | "in" | "oidc" | "password" | "setup";
type AuthMode = "oidc" | "password" | "setup" | "dev";

function AuthGate() {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [devBypass, setDevBypass] = useState(false);
  const modeRef = useRef<AuthMode>("oidc");

  useEffect(() => {
    let cancelled = false;
    setUnauthorizedHandler(() => {
      if (!cancelled && modeRef.current !== "dev") {
        setStatus(modeRef.current === "password" ? "password" : "oidc");
      }
    });

    void fetch("/api/auth/session", { cache: "no-store" })
      .then(
        (res) =>
          res.json() as Promise<{
            mode?: AuthMode;
            user?: unknown;
          }>
      )
      .then((data) => {
        if (cancelled) return;
        if (
          data.mode === "password" ||
          data.mode === "setup" ||
          data.mode === "dev"
        ) {
          modeRef.current = data.mode;
        } else {
          modeRef.current = "oidc";
        }
        setDevBypass(data.mode === "dev");
        if (data.user) setStatus("in");
        else if (data.mode === "password") setStatus("password");
        else if (data.mode === "setup") setStatus("setup");
        else setStatus("oidc");
      })
      .catch(() => {
        if (!cancelled) setStatus("oidc");
      });

    return () => {
      cancelled = true;
      setUnauthorizedHandler(null);
    };
  }, []);

  if (status === "loading") {
    return (
      <main className="shell shell--app">
        <LoadingState />
      </main>
    );
  }
  if (status === "setup") return <LoginScreen mode="setup" />;
  if (status === "password") {
    return <LoginScreen mode="password" onSuccess={() => setStatus("in")} />;
  }
  if (status === "oidc") return <LoginScreen mode="oidc" />;
  return <QbDashboard hideLogout={devBypass} />;
}

export function WebApp() {
  return (
    <I18nProvider>
      <ServiceWorkerRegister />
      <AuthGate />
    </I18nProvider>
  );
}
