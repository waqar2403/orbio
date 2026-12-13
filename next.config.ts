import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // No floating Next.js button, in development either. Production never shows it.
  devIndicators: false,
  // NEXT_OUTPUT=standalone builds a self-contained server (node .next/standalone/server.js) for a plain VM.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  cacheComponents: true,
  partialPrefetching: true,
  // The former posts library now lives on the dashboard. Keep old bookmarks working.
  async redirects() {
    return [{ source: "/posts", destination: "/dashboard", permanent: false }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
