"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/components/ui/I18nProvider";

type Props = {
  title: string;
  children: ReactNode;
  onClose: () => void;
};

const DISMISS_PX = 72;
const EXIT_MS = 220;
const FOCUSABLE =
  'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]';

/** Rendered only after a user action, so `document` is always available. */
export function Sheet({ title, children, onClose }: Props) {
  const { t } = useI18n();
  const titleId = useId();
  const startY = useRef(0);
  const dragging = useRef(false);
  const [offset, setOffset] = useState(0);
  const [entered, setEntered] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  // Read during the first render: `autoFocus` inside the panel runs before effects.
  const [opener] = useState(() => document.activeElement);

  useEffect(() => {
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus();
    return () => {
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, [opener]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setEntered(true));
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.cancelAnimationFrame(id);
      document.body.style.overflow = prev;
    };
  }, []);

  const close = useCallback(() => {
    // Drop the drag offset too, or the panel stays put instead of sliding out.
    setOffset(0);
    setEntered(false);
    window.setTimeout(onClose, EXIT_MS);
  }, [onClose]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        close();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const items = panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE);
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
      const active = document.activeElement;
      const outside = !panelRef.current.contains(active);
      if (event.shiftKey) {
        if (!outside && active !== first && active !== panelRef.current) return;
        event.preventDefault();
        last.focus();
      } else if (outside || active === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [close]);

  function onHandlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    dragging.current = true;
    startY.current = event.clientY;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onHandlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!dragging.current) return;
    const dy = Math.max(0, event.clientY - startY.current);
    setOffset(dy);
  }

  function onHandlePointerUp() {
    if (!dragging.current) return;
    dragging.current = false;
    if (offset >= DISMISS_PX) {
      close();
      return;
    }
    setOffset(0);
  }

  return createPortal(
    <div
      className={`sheet${entered ? " sheet--open" : ""}`}
      role="presentation"
    >
      <button
        type="button"
        className="sheet__backdrop"
        tabIndex={-1}
        aria-label={t("sheet.close")}
        onClick={close}
      />
      <div
        ref={panelRef}
        tabIndex={-1}
        className="sheet__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={
          offset
            ? { transform: `translateY(${offset}px)`, transition: "none" }
            : undefined
        }
      >
        <div
          className="sheet__handle"
          onPointerDown={onHandlePointerDown}
          onPointerMove={onHandlePointerMove}
          onPointerUp={onHandlePointerUp}
          onPointerCancel={onHandlePointerUp}
        >
          <span className="sheet__grab" />
        </div>
        <div className="sheet__header">
          <h2 id={titleId} className="sheet__title">
            {title}
          </h2>
          <button type="button" className="btn btn--sm" onClick={close}>
            {t("sheet.done")}
          </button>
        </div>
        <div className="sheet__body">{children}</div>
      </div>
    </div>,
    document.body
  );
}
