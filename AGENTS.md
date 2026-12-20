# AGENTS.md — AI / Cursor 開發指引

> **文件地圖**：[`docs/README.md`](docs/README.md) · **任務步驟**：[`docs/ai/tasks.md`](docs/ai/tasks.md)

## 專案

個人 **qBittorrent Web App**（PWA），以 Docker 執行並代理 qBittorrent。瀏覽器用 Pocket ID（OIDC）登入；伺服器用 `QBITTORRENT_USERNAME`／`QBITTORRENT_PASSWORD` 連線。反向代理負責 HTTPS。

- 部署：Docker Compose；Web App 僅綁定宿主機 localhost
- 語系：四語；設定（語系、主題、快速加入分類）存在伺服器，`localStorage` 只做快取
- 白名單個人工具；勿做成 SaaS

## 分層（必記）

```
src/components/* → src/lib/api/client.ts → src/app/api/qb/* → src/lib/qb/qbittorrent.ts → qB
```

| 層 | 路徑 | 規則 |
|----|------|------|
| UI | `src/components/` | client only；字串 → `src/lib/ui/i18n.ts` |
| 前端 API | `src/lib/api/client.ts` | 只打 `/api/qb/*` |
| Route | `src/app/api/qb/**/route.ts` | `withApi` 錯誤處理 |
| qB | `src/lib/qb/qbittorrent.ts` | **唯一**打 qBittorrent |

## 閱讀順序

1. [`docs/architecture/overview.md`](docs/architecture/overview.md)
2. [`docs/architecture/codebase.md`](docs/architecture/codebase.md)
3. [`docs/reference/api-routes.md`](docs/reference/api-routes.md)
4. [`docs/reference/environment.md`](docs/reference/environment.md)
5. [`docs/ai/tasks.md`](docs/ai/tasks.md) — 依任務查步驟

## 硬規則

- `/api/qb/*` 需要登入 session；開發模式（`next dev`）略過 Pocket ID。不可直接公開正式容器 port 3000
- qB CSRF：`Origin`/`Referer` 正確；pause 先 `stop` 再 `pause`
- 不提交 `.env*`、`deploy/.env`
- 回覆使用者用**繁體中文**
- 新功能：`lib/qb/qbittorrent.ts` → route → `lib/api/client.ts` → component + `lib/ui/i18n.ts`（四語）

## 部署

[`docs/guides/deployment.md`](docs/guides/deployment.md) · `deploy/.env.example` · `deploy/`

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
