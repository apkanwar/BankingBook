import type { NextConfig } from "next";

// Baseline security headers on every response. No Content-Security-Policy
// yet: screenshot import loads tesseract.js workers and WASM from a CDN, so a
// CSP needs its own testing pass before it can be switched on safely.
const securityHeaders = [
  // Browsers only reach the site over HTTPS for the next two years.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  // Don't guess content types (stops script-as-image tricks).
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Never let another site frame BankingBook (clickjacking).
  { key: "X-Frame-Options", value: "DENY" },
  // Send only the origin, not full URLs, when linking out.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The site never needs these device features.
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
];

const nextConfig: NextConfig = {
  // Compile the workspace packages (shipped as TS source) from this app.
  transpilePackages: ["@bankingbook/core", "@bankingbook/ui"],
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
