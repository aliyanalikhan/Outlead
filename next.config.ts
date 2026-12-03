import type { NextConfig } from "next";

// Stops other sites framing the pages (clickjacking) and tightens browser defaults.
const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  // The five setup pages became sections of one page; old links and bookmarks still land there.
  redirects: async () =>
    Object.entries({ company: "profile", targeting: "targeting", schedule: "schedule", "auto-replies": "replies", email: "emails" }).map(
      ([page, section]) => ({ source: `/app/setup/${page}`, destination: `/app/setup#${section}`, permanent: false }),
    ),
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
