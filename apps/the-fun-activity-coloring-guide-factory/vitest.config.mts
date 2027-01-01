import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  // The preview component (TSX) is rendered in tests; Next keeps JSX for its own compiler.
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    globals: true,
    testTimeout: 20000,
    hookTimeout: 20000,
    fileParallelism: false,
    // Tests never touch the studio's real database or media: see tests/setup-db.ts
    globalSetup: ["./tests/setup-db.ts"],
    env: {
      DATABASE_URL: "file:./test.db",
      STORAGE_DIR: "./.test-storage",
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
