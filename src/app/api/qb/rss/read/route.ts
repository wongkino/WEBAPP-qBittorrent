import {
  jsonOk,
  optionalString,
  readRequiredString,
  withApi,
} from "@/lib/api";
import { markRssArticleRead } from "@/lib/qb/qbittorrent";

export const POST = withApi(async (request) => {
  const parsed = await readRequiredString(request, "path");
  if (parsed instanceof Response) return parsed;
  await markRssArticleRead(
    parsed.value,
    optionalString(parsed.body, "articleId")
  );
  return jsonOk();
});
