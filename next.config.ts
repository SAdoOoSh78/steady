import type { NextConfig } from "next";

// Static export for GitHub Pages: every page is plain HTML/JS, data is loaded in the
// browser from Supabase (protected by Row Level Security). The site is served under
// /<repo>, set through NEXT_PUBLIC_BASE_PATH at build time ("" when running locally).
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
  poweredByHeader: false,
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
