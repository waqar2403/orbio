import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // No floating Next.js button, in development either. Production never shows it.
  devIndicators: false,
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
