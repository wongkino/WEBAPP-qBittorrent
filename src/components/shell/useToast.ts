"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const TOAST_MS = 2800;
/** Errors take longer to read and usually need a decision. */
const ERROR_TOAST_MS = 5000;

export type ShowToast = (text: string, error?: boolean) => void;

export function useToast() {
  const [toast, setToast] = useState<{ text: string; error: boolean } | null>(
    null
  );
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const showToast = useCallback<ShowToast>((text, error = false) => {
    window.clearTimeout(timer.current);
    setToast({ text, error });
    timer.current = window.setTimeout(
      () => setToast(null),
      error ? ERROR_TOAST_MS : TOAST_MS
    );
  }, []);

  return { toast, showToast };
}
