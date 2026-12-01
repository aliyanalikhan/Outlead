import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "server-only": path.resolve("node_modules/server-only/empty.js"),
      "@": path.resolve("src"),
    },
  },
  test: {
    environment: "node",
    include: ["test/integration/**/*.test.ts"],
    fileParallelism: false, // suites share one database
    testTimeout: 30_000,
    hookTimeout: 30_000,
    globalSetup: "test/setup/global-setup.ts",
    setupFiles: "test/setup/env.ts",
  },
});
