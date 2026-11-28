import { defineConfig, devices } from "@playwright/test";

import path from "node:path";

// ======================================
// E2E CONFIGURATION
// ======================================

const FRONTEND_URL = "http://localhost:3100";

const BACKEND_URL = "http://localhost:5100";

export default defineConfig({
  testDir: "./tests/e2e",

  testMatch: "**/*.spec.ts",

  fullyParallel: false,

  forbidOnly: !!process.env.CI,

  retries: process.env.CI ? 2 : 0,

  workers: 1,

  timeout: 60000,

  expect: {
    timeout: 15000,
  },

  // ====================================
  // REPORTERS
  // ====================================

  reporter: [["list"], ["html", { open: "never" }]],

  outputDir: "./test-results",

  // ====================================
  // BROWSER CONFIGURATION
  // ====================================

  use: {
    baseURL: FRONTEND_URL,

    actionTimeout: 15000,

    navigationTimeout: 60000,

    trace: "retain-on-failure",

    screenshot: "only-on-failure",

    video: "retain-on-failure",

    viewport: {
      width: 1440,
      height: 900,
    },
  },

  projects: [
    {
      name: "chromium",

      use: {
        ...devices["Desktop Chrome"],
        viewport: {
          width: 1440,
          height: 900,
        },
      },
    },
  ],

  // ====================================
  // AUTOMATED SERVER STARTUP
  // ====================================

  webServer: [
    {
      name: "FoodNest E2E Backend",

      command: "npm run test:e2e:server",

      cwd: path.resolve(__dirname, "../backend"),

      url: `${BACKEND_URL}/api/health`,

      timeout: 180000,

      reuseExistingServer: false,

      stdout: "pipe",

      stderr: "pipe",

      env: {
        NODE_ENV: "test",
      },
    },

    {
      name: "FoodNest E2E Frontend",

      command: "npm run dev -- --port 3100",

      cwd: __dirname,

      url: FRONTEND_URL,

      timeout: 180000,

      reuseExistingServer: false,

      stdout: "pipe",

      stderr: "pipe",

      env: {
        NODE_ENV: "development",

        NEXT_PUBLIC_API_URL: BACKEND_URL,

        INTERNAL_API_URL: BACKEND_URL,

        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
