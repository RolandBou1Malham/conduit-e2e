import { defineConfig, devices } from "@playwright/test";

/**
 * Playwright configuration for Conduit E2E tests.
 *
 * Architecture:
 * - Tests run against a LOCAL caching proxy (localhost:3000) instead of the
 *   live demo site directly. This avoids DNS/network dependency for the initial
 *   page load.
 * - The proxy (server/proxy.cjs) fetches the Angular app from demo.realworld.show
 *   on first use, caches it in fixtures/app-cache/, an11d serves from cache on
 *   subsequent runs — making tests fully offline after the first successful run.
 * - All API calls (/api/**) are intercepted by Playwright's page.route() at the
 *   browser level, so they never reach the proxy or the live backend.
 *
 * First-time setup (requires internet, run once):
 *   node scripts/cache-app.cjs
 *
 * Then run tests (works offline):
 *   npx playwright test
 */
export default defineConfig({
  testDir: "./tests",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 4 : undefined,
  reporter: [
    ["html", { open: "never" }],
    ["list"],
    ...(process.env.CI ? [["github"] as ["github"]] : []),
  ],
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    actionTimeout: 15_000,
    navigationTimeout: 30_000,
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    // Use process.execPath so Playwright can find Node regardless of PATH quirks.
    command: `"${process.execPath}" server/proxy.cjs`,
    port: 3000,
    timeout: 30_000,
    // Reuse an already-running server in local dev to save startup time.
    // In CI always start fresh.
    reuseExistingServer: !process.env.CI,
    stdout: "pipe",
    stderr: "pipe",
  },
});
