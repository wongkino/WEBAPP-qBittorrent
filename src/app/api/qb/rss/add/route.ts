import {
  jsonOk,
  optionalString,
  readRequiredString,
  withApi,
} from "@/lib/api";
import { addRssFeed } from "@/lib/qb/qbittorrent";

export const POST = withApi(async (request) => {
  const parsed = await readRequiredString(request, "url");
  if (parsed instanceof Response) return parsed;
  await addRssFeed(parsed.value, optionalString(parsed.body, "path"));
  return jsonOk();
});
