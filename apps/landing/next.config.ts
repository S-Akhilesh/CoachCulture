import type { NextConfig } from "next"
import path from "path"

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Never shown inside another site's page.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ]
  },
  transpilePackages: ["@formfit/ui", "@formfit/shared"],
  turbopack: {
    // Monorepo root — required so Turbopack resolves workspaces correctly
    root: path.join(__dirname, "../.."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
}

export default nextConfig
