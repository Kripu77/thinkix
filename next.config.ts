import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  experimental: {
    optimizePackageImports: ['@phosphor-icons/react'],
  },
  transpilePackages: [
    '@plait-board/react-board',
    '@plait-board/react-text',
    '@thinkix/excalidraw-to-thinkix',
    '@thinkix/mermaid-to-thinkix',
  ],
  turbopack: {
    root: process.cwd(),
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: "img-src 'self' data: blob:; frame-src https://www.youtube-nocookie.com; frame-ancestors 'self'" },
          // The address holds the room id, which /ingest would pass on to PostHog.
          { key: "Referrer-Policy", value: "strict-origin" },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: "https://us-assets.i.posthog.com/static/:path*",
      },
      {
        source: "/ingest/:path*",
        destination: "https://us.i.posthog.com/:path*",
      },
    ];
  },
  // PostHog calls its API with trailing slashes.
  skipTrailingSlashRedirect: true,
};

export default nextConfig;
