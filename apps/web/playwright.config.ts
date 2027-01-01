import { defineConfig } from "@playwright/test";

/**
 * End-to-end tests: the built website against a local Supabase, never the live
 * project (see e2e/README.md). `E2E_*` come from `supabase status -o env`.
 */
const PORT = Number(process.env.E2E_PORT ?? 3210);
const API_URL = process.env.E2E_API_URL ?? "http://127.0.0.1:54321";

if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(API_URL))
  throw new Error(`E2E tests only run against a local Supabase, not ${API_URL}`);

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  workers: Number(process.env.E2E_WORKERS ?? 4),
  timeout: 45_000,
  expect: { timeout: 8_000 },
  forbidOnly: !!process.env.CI,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 900 },
    locale: "en-CA",
    timezoneId: "America/Toronto",
    trace: "off",
  },
  webServer: {
    command: `pnpm exec next start -p ${PORT}`,
    url: `http://localhost:${PORT}/robots.txt`,
    reuseExistingServer: true,
  },
});
