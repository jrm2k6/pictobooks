import { defineConfig, devices } from "@playwright/test";
import { clerkSetup } from "@clerk/testing/playwright";
import { config } from "dotenv";

// Load .env.local so CLERK_SECRET_KEY is available to the test process
// (Vite loads it for the dev server, but Playwright runs in a separate process)
config({ path: ".env.local" });

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",

  use: {
    baseURL: "http://127.0.0.1:4176",
    trace: "on-first-retry",
  },

  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],

  webServer: [
    {
      command: "pnpm --filter pipeline-cloudflare dev",
      cwd: "../..",
      port: 8787,
      reuseExistingServer: !process.env.CI,
      timeout: 60_000,
    },
    {
      command: "pnpm dev",
      url: "http://127.0.0.1:4176",
      reuseExistingServer: !process.env.CI,
      env: {
        VITE_CLERK_PUBLISHABLE_KEY:
          process.env.VITE_CLERK_PUBLISHABLE_KEY ?? "",
      },
    },
  ],

  globalSetup: "./e2e/global-setup.js",
});
