import { jsonOk, readHashesBody, withApi } from "@/lib/api";
import { deleteTorrents } from "@/lib/qb/qbittorrent";

export const POST = withApi(async (request) => {
  const parsed = await readHashesBody(request);
  if (parsed instanceof Response) return parsed;
  await deleteTorrents(parsed.hashes, parsed.body.deleteFiles === true);
  return jsonOk();
});
