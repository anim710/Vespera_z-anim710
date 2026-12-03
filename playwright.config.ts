import { defineConfig, devices } from "@playwright/test";
import { BASE_URL, DATABASE_URL, E2E_PORT } from "./e2e/helpers";

export default defineConfig({
  testDir: "e2e",
  // Tests share one database; serial runs keep them independent and readable.
  workers: 1,
  // A freshly built server is slow on first hits; defaults (30s/5s) flake then.
  timeout: 60_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: BASE_URL, trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // A real production build: the dev server recompiles and reloads mid-test.
    command: `npm run build && npx next start -p ${E2E_PORT}`,
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: !process.env.CI,
    timeout: 300_000,
    env: {
      DATABASE_URL,
      BETTER_AUTH_URL: BASE_URL,
      BETTER_AUTH_SECRET:
        process.env.BETTER_AUTH_SECRET ?? "e2e-only-secret-not-for-production",
      // Production refuses to email without Resend; print to the log instead.
      EMAIL_TRANSPORT: "console",
      // Tests never call Cloudflare; blank keys switch Turnstile off.
      NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
      TURNSTILE_SECRET_KEY: "",
      // Tests never fetch real news feeds.
      NEWS_FEEDS: "off",
    },
  },
});
