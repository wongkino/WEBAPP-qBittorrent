import { NextResponse } from "next/server";
import type { ApiErrorCode } from "@/lib/api/errors";
import { readSession } from "@/lib/auth/session";
import { QBitError } from "@/lib/qb/qbittorrent";

/** Torrent hashes only. Also keeps out qBittorrent's `all`, which targets every torrent. */
const HASHES_PATTERN = /^[0-9a-f]+(\|[0-9a-f]+)*$/i;

export function jsonError(
  message: string,
  status: number,
  code: ApiErrorCode = "unknown"
) {
  return NextResponse.json({ error: message, code }, { status });
}

export function jsonOk(data: Record<string, unknown> = { ok: true }) {
  return NextResponse.json(data);
}

/** Shared error-handling shell for authenticated API routes. Requires a session; development skips login. */
export function withApi(
  handler: (request: Request) => Promise<Response> | Response
) {
  return async (request: Request) => {
    try {
      const user = await readSession(request);
      if (!user) return jsonError("Unauthorized", 401, "unauthorized");
      return await handler(request);
    } catch (err) {
      return handleApiError(err);
    }
  };
}

/** Parsed JSON object, or null when the body is not one. */
async function readJsonObject(
  request: Request
): Promise<Record<string, unknown> | null> {
  try {
    const body: unknown = await request.json();
    return body && typeof body === "object" && !Array.isArray(body)
      ? (body as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

/** Trimmed string field, or undefined when it is missing, blank, or not a string. */
export function optionalString(
  body: Record<string, unknown>,
  key: string
): string | undefined {
  const value = body[key];
  return typeof value === "string" ? value.trim() || undefined : undefined;
}

/** Parse JSON body and require a non-empty string field. */
export async function readRequiredString(
  request: Request,
  key: string
): Promise<{ value: string; body: Record<string, unknown> } | Response> {
  const body = await readJsonObject(request);
  if (!body) return jsonError("Invalid JSON", 400);
  const value = optionalString(body, key);
  if (!value) return jsonError(`${key} is required`, 400);
  return { value, body };
}

/** Parse JSON body and require `hashes`: hex hashes joined with `|`. */
export async function readHashesBody(
  request: Request
): Promise<{ hashes: string; body: Record<string, unknown> } | Response> {
  const parsed = await readRequiredString(request, "hashes");
  if (parsed instanceof Response) return parsed;
  if (!HASHES_PATTERN.test(parsed.value)) {
    return jsonError("hashes is invalid", 400);
  }
  return { hashes: parsed.value, body: parsed.body };
}

function handleApiError(err: unknown) {
  if (err instanceof QBitError) {
    return jsonError(err.message, err.status, err.code);
  }
  console.error(err);
  return jsonError("Internal server error", 500);
}
