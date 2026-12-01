import { defineConfig, devices } from "@playwright/test";

const PORT = 3100;
const ORIGIN = `http://localhost:${PORT}`;

/**
 * End-to-end tests run against a PRODUCTION build (`next build` first) on a fresh, seeded
 * database (slss_e2e). Data is fictional.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: { baseURL: ORIGIN, trace: "off", screenshot: "only-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] }, grep: /@mobile/ },
  ],
  webServer: {
    // Playwright starts the web server before globalSetup, so the fresh fictional DB is built here.
    command: "redis-cli -n 15 flushdb && bash scripts/reset-dev-db.sh slss_e2e && scripts/start-standalone.sh",
    url: `${ORIGIN}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      ...(process.env as Record<string, string>),
      NODE_ENV: "production",
      PORT: String(PORT),
      REDIS_URL: process.env.E2E_REDIS_URL ?? "redis://localhost:6379/15", // isolated, flushed each run
      HOSTNAME: "127.0.0.1",
      APP_ORIGIN: ORIGIN,
      DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgres://postgres@localhost:5432/slss_e2e",
    },
  },
});
