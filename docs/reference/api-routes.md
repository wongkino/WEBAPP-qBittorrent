# API Routes 參考

`lib/api/client.ts` → `app/api/qb/*` → `lib/qb/qbittorrent.ts` → qBittorrent。

`/api/qb/*` 與 `/api/settings` 由 `withApi` 檢查 session，未登入回 401。開發模式（`next dev`）略過這項檢查。

## 登入

| 用途 | HTTP |
|------|------|
| 開始 Pocket ID 登入 | `GET /api/auth/login` |
| OIDC callback | `GET /api/auth/callback` |
| 目前 session | `GET /api/auth/session` |
| 登出 | `POST /api/auth/logout` |

## 設定

| lib/api/client | HTTP |
|------------|------|
| `fetchAppSettings` | `GET /api/settings` |
| `saveAppSettings` | `PUT /api/settings` |

## 下載

| lib/api/client | HTTP |
|------------|------|
| `fetchSnapshot` | `GET /api/qb/snapshot` |
| `fetchTorrents` | `GET /api/qb/torrents` |
| `addTorrentUrl` | `POST /api/qb/add` |
| `pauseTorrents` / `resumeTorrents` | `POST /api/qb/pause` / `resume` |
| `deleteTorrents` | `POST /api/qb/delete` |
| `setTorrentCategory` | `POST /api/qb/category` |

## RSS

| lib/api/client | HTTP |
|------------|------|
| `fetchRssFeeds` | `GET /api/qb/rss` |
| `addRssFeed` / `removeRssFeed` | `POST /api/qb/rss/add` / `remove` |
| `refreshRssFeed` / `markRssRead` | `POST /api/qb/rss/refresh` / `read` |

多 hash 的 request body 使用 `|` 串接。每個 hash 必須是十六進位；其他值（包含 qB 的 `all`）回 400。

## 錯誤格式

`/api/qb/*` 與 `/api/settings` 失敗時回 `{ "error": string, "code": string }`。`error` 供除錯，畫面文字由前端依 `code` 翻譯（`lib/api/errors.ts`）。

| code | HTTP | 意義 |
|------|------|------|
| `unauthorized` | 401 | 沒有有效 session |
| `qb_not_configured` | 500 | 缺少 qB 連線設定 |
| `qb_unreachable` | 502 | 連不到 qB |
| `qb_auth` | 502 | qB 拒絕帳密 |
| `qb_timeout` | 504 | qB 超過 15 秒沒有回應 |
| `add_rejected` | 422 | qB 不接受連結（回應 `Fails.`） |
| `unknown` | 其他 | 其餘錯誤，例如 400 的格式錯誤 |
