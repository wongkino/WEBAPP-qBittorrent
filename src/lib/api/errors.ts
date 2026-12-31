import type { MessageKey } from "@/lib/ui/i18n";

/** Reasons the UI can explain in the user's language. */
const CODE_MESSAGES = {
  network: "error.network",
  timeout: "error.timeout",
  unauthorized: "error.unauthorized",
  qb_unreachable: "error.qbUnreachable",
  qb_timeout: "error.qbTimeout",
  qb_auth: "error.qbAuth",
  qb_not_configured: "error.qbNotConfigured",
  add_rejected: "error.addRejected",
} as const satisfies Record<string, MessageKey>;

export type ApiErrorCode = keyof typeof CODE_MESSAGES | "unknown";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: ApiErrorCode = "unknown"
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function toErrorCode(value: unknown): ApiErrorCode {
  return typeof value === "string" && Object.hasOwn(CODE_MESSAGES, value)
    ? (value as ApiErrorCode)
    : "unknown";
}

/** Text to show for a failure. Unmapped server errors keep their detail. */
export function errorText(
  err: unknown,
  t: (key: MessageKey) => string,
  fallback: MessageKey
): string {
  if (!(err instanceof ApiError)) return t(fallback);
  if (err.code !== "unknown") return t(CODE_MESSAGES[err.code]);
  return `${t(fallback)} (${err.message})`;
}
