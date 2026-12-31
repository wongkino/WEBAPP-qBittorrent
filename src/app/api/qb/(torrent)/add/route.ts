import {
  jsonOk,
  optionalString,
  readRequiredString,
  withApi,
} from "@/lib/api";
import { addTorrent } from "@/lib/qb/qbittorrent";

export const POST = withApi(async (request) => {
  const parsed = await readRequiredString(request, "urls");
  if (parsed instanceof Response) return parsed;
  await addTorrent(parsed.value, optionalString(parsed.body, "category"));
  return jsonOk();
});
