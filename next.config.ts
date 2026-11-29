import type { NextConfig } from "next";

// NEXT_PUBLIC_STATIC=1 builds a static export for GitHub Pages (see scripts/build-pages.sh).
const isStatic = process.env.NEXT_PUBLIC_STATIC === "1";
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || undefined;

const nextConfig: NextConfig = {
  // PPR has no meaning in a static export, and Next refuses to combine them.
  cacheComponents: !isStatic,
  partialPrefetching: !isStatic,
  ...(isStatic && { output: "export", basePath, trailingSlash: true, images: { unoptimized: true } }),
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
