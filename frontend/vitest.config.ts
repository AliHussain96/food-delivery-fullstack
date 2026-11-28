import { defineConfig } from "vitest/config";

import react from "@vitejs/plugin-react";

import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [
    react(),
    tsconfigPaths(),
  ],

  test: {
    environment: "jsdom",

    globals: false,

    setupFiles: [
      "./tests/setup/setup.ts",
    ],

    include: [
      "tests/unit/**/*.test.{ts,tsx}",
      "tests/components/**/*.test.{ts,tsx}",
    ],

    exclude: [
      "node_modules/**",
      ".next/**",
      "tests/e2e/**",
    ],

    clearMocks: true,

    restoreMocks: true,

    testTimeout: 10000,

    coverage: {
      provider: "v8",

      reporter: [
        "text",
        "html",
        "lcov",
      ],

      reportsDirectory: "./coverage",

      include: [
        "src/**/*.{ts,tsx}",
      ],

      exclude: [
        "src/**/*.d.ts",
      ],
    },
  },
});
