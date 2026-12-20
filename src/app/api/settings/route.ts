import { NextResponse } from "next/server";
import { jsonOk, withApi } from "@/lib/api";
import {
  parseSettingsPatch,
  readAppSettings,
  writeAppSettings,
} from "@/lib/settings/store";

export const GET = withApi(async () => {
  const { settings, persisted } = await readAppSettings();
  return jsonOk({ ...settings, persisted });
});

export const PUT = withApi(async (request) => {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const patch = parseSettingsPatch(body);
  if (!patch) {
    return NextResponse.json({ error: "Invalid settings" }, { status: 400 });
  }

  const settings = await writeAppSettings(patch);
  return jsonOk({ ...settings, persisted: true });
});
