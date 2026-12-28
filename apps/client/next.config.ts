import type { NextConfig } from "next";
import path from "path";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Labels error reports (packages/shared/src/monitoring).
  env: {
    NEXT_PUBLIC_APP_NAME: "client",
    NEXT_PUBLIC_APP_ENV: process.env.VERCEL_ENV ?? "local",
    NEXT_PUBLIC_APP_RELEASE: process.env.VERCEL_GIT_COMMIT_SHA ?? "",
  },
  partialPrefetching: true,
  transpilePackages: ["@formfit/ui", "@formfit/shared"],
  turbopack: {
    root: path.join(__dirname, "../.."),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
