"use client";

import { EmptyState } from "@/components/state/EmptyState";
import { useI18n } from "@/components/ui/I18nProvider";
import { AlertIcon } from "@/components/ui/icons";

type Props = {
  title: string;
  hint?: string;
  onRetry: () => void;
};

export function ErrorState({ title, hint, onRetry }: Props) {
  const { t } = useI18n();
  return (
    <EmptyState
      role="alert"
      icon={<AlertIcon size={28} />}
      title={title}
      hint={hint}
      action={
        <button
          type="button"
          className="btn btn--primary empty__action"
          onClick={onRetry}
        >
          {t("app.retry")}
        </button>
      }
    />
  );
}
