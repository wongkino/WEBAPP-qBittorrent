import {
  jsonOk,
  optionalString,
  readHashesBody,
  withApi,
} from "@/lib/api";
import { setTorrentCategory } from "@/lib/qb/qbittorrent";

export const POST = withApi(async (request) => {
  const parsed = await readHashesBody(request);
  if (parsed instanceof Response) return parsed;
  await setTorrentCategory(
    parsed.hashes,
    optionalString(parsed.body, "category") ?? ""
  );
  return jsonOk();
});
