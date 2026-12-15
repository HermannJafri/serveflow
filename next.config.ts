import type { NextConfig } from "next";

// Evaluate before Next can generate pages, load a rewrite or open a dev server.
// Public build flags are inlined. A deployed server must also opt in explicitly.
if (process.env.NEXT_PUBLIC_APP_MODE !== "demo") {
  throw new Error("ServeFlow requires NEXT_PUBLIC_APP_MODE=demo. Network mode is unavailable.");
}

const development = process.env.NODE_ENV === "development";
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'" + (development ? " 'unsafe-eval'" : ""),
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' data: blob:",
  "worker-src 'self' blob:",
  "frame-ancestors 'none'",
  "frame-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

const config: NextConfig = {
  turbopack: { root: process.cwd() },
  // Builds run offline. Advisory review is a separate release check.
  experimental: { agentUpgrade: false },
  poweredByHeader: false,
  reactStrictMode: true,
  devIndicators: false,
  images: { remotePatterns: [] },
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Content-Security-Policy", value: csp },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), payment=(), usb=(), geolocation=()" },
        { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains; preload" },
      ],
    }];
  },
  async rewrites() {
    return [];
  },
};
export default config;
