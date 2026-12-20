import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

/** Non-loopback IPv4 addresses on this machine (host or container). */
function lanDevOrigins(): string[] {
  const hosts = new Set<string>();
  for (const nets of Object.values(networkInterfaces())) {
    for (const net of nets ?? []) {
      if (net.internal) continue;
      const family = String(net.family);
      if (family !== "IPv4" && family !== "4") continue;
      hosts.add(net.address);
    }
  }
  return [...hosts];
}

/** Origins allowed to load `/_next/*` + HMR in `next dev`. */
function devAllowedOrigins(): string[] {
  const hosts = new Set<string>(["127.0.0.1", "localhost", "::1"]);
  for (const ip of lanDevOrigins()) hosts.add(ip);

  const extra = process.env.DEV_ALLOWED_ORIGINS;
  if (extra) {
    for (const part of extra.split(/[,\s]+/)) {
      const host = part.trim();
      if (host) hosts.add(host);
    }
  }

  return [...hosts];
}

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    agentUpgrade: "latest",
  },
  // Next 16 blocks cross-origin `/_next/*` + HMR unless listed here.
  // Docker dev: pass the host LAN IP via DEV_ALLOWED_ORIGINS (see npm run dev:docker).
  allowedDevOrigins: devAllowedOrigins(),
  async headers() {
    return [
      {
        // Service Worker 必須可即時更新，不可長期快取
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, must-revalidate",
          },
          {
            key: "Content-Type",
            value: "application/manifest+json",
          },
        ],
      },
      {
        // iOS 主畫面 PWA 會快取 HTML；避免長期卡在舊版 UI
        source: "/((?!api|_next|favicon|icon|manifest|sw\\.js).*)",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
