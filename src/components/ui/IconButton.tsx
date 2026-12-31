"use client";

import type { ReactNode } from "react";

type Props = {
  /** Accessible name, also shown as the tooltip. */
  label: string;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  tone?: "primary" | "danger";
  children: ReactNode;
};

export function IconButton({
  label,
  onClick,
  type = "button",
  disabled,
  tone,
  children,
}: Props) {
  return (
    <button
      type={type}
      className={`btn btn--icon btn--sm${tone ? ` btn--${tone}` : ""}`}
      disabled={disabled}
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
