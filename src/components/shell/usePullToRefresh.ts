"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { pageScrollTop } from "@/lib/ui/page-scroll";

const THRESHOLD = 64;
const MAX_PULL = 96;
const RESISTANCE = 0.45;
/** Movement before the pull takes the pointer over from buttons underneath. */
const CAPTURE_PX = 8;
const WHEEL_IDLE_MS = 160;
const FORM_FIELDS = "input, textarea, select";

type Options = {
  enabled: boolean;
  onRefresh: () => Promise<void>;
};

/** Pull down at the top of the page, by touch, mouse drag, or wheel. */
export function usePullToRefresh({ enabled, onRefresh }: Options) {
  const [pull, setPullState] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const pullRef = useRef(0);
  const refreshingRef = useRef(false);
  /** Set during a pointer pull; null during a wheel pull. */
  const startY = useRef<number | null>(null);

  const setPull = useCallback((next: number) => {
    pullRef.current = next;
    setPullState(next);
  }, []);

  const cancel = useCallback(() => {
    startY.current = null;
    setPull(0);
  }, [setPull]);

  const release = useCallback(async () => {
    const shouldRefresh = pullRef.current >= THRESHOLD && !refreshingRef.current;
    cancel();
    if (!shouldRefresh) return;
    refreshingRef.current = true;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      refreshingRef.current = false;
      setRefreshing(false);
    }
  }, [cancel, onRefresh]);

  useEffect(() => {
    if (!enabled) return;
    let idleTimer: number | undefined;

    const onWheel = (event: WheelEvent) => {
      if (refreshingRef.current) return;
      // Leave pinch zoom and sideways scrolling to the browser.
      if (event.ctrlKey || Math.abs(event.deltaX) > Math.abs(event.deltaY)) {
        return;
      }
      const pulling = startY.current === null && pullRef.current > 0;
      if (pageScrollTop() > 0) {
        if (pulling) cancel();
        return;
      }
      if (event.deltaY >= 0) {
        if (pulling) {
          window.clearTimeout(idleTimer);
          void release();
        }
        return;
      }
      event.preventDefault();
      startY.current = null;
      setPull(
        Math.min(
          pullRef.current + Math.abs(event.deltaY) * RESISTANCE,
          MAX_PULL
        )
      );
      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => void release(), WHEEL_IDLE_MS);
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.clearTimeout(idleTimer);
    };
  }, [cancel, enabled, release, setPull]);

  function onPointerDown(event: ReactPointerEvent<HTMLElement>) {
    if (!enabled || refreshingRef.current || pageScrollTop() > 0) return;
    if ((event.target as Element).closest(FORM_FIELDS)) return;
    startY.current = event.clientY;
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (startY.current === null) return;
    if (event.pointerType === "mouse" && event.buttons === 0) return;
    if (pageScrollTop() > 0) {
      cancel();
      return;
    }
    const delta = Math.max(0, event.clientY - startY.current);
    const next = Math.min(delta * RESISTANCE, MAX_PULL);
    const target = event.currentTarget;
    if (next > CAPTURE_PX && !target.hasPointerCapture(event.pointerId)) {
      target.setPointerCapture(event.pointerId);
    }
    setPull(next);
  }

  function onPointerUp() {
    if (startY.current !== null) void release();
  }

  return {
    pull,
    refreshing,
    armed: pull >= THRESHOLD && !refreshing,
    active: refreshing || pull > CAPTURE_PX,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: cancel },
  };
}
