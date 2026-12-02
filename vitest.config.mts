import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
    setupFiles: ["tests/unit/setup.ts"],
    globalSetup: ["tests/unit/global-setup.ts"],
    testTimeout: 20_000,
    fileParallelism: false,
  },
  resolve: {
    alias: {
      "@/config": path.resolve(__dirname, "config"),
      "@": path.resolve(__dirname, "src"),
    },
  },
});
