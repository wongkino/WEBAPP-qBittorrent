import { saveAppSettings } from "@/lib/api/client";

/** Best effort: this browser already has the value, so a failed save is not shown. */
export function syncSettings(patch: Parameters<typeof saveAppSettings>[0]) {
  void saveAppSettings(patch).catch(() => undefined);
}
