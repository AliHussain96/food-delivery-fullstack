import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",

    globals: false,

    include: [
      "tests/**/*.test.ts",
    ],

    exclude: [
      "node_modules/**",
      "dist/**",
    ],

    setupFiles: [
      "./tests/setup/env.ts",
    ],

    testTimeout: 30000,

    hookTimeout: 180000,

    fileParallelism: false,

    clearMocks: true,

    restoreMocks: true,

    coverage: {
      provider: "v8",

      reporter: [
        "text",
        "html",
        "lcov",
      ],

      reportsDirectory: "./coverage",

      include: [
        "src/**/*.ts",
      ],

      exclude: [
        "src/server.ts",
        "src/**/*.d.ts",
      ],
    },
  },
});
