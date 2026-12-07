import { defineConfig } from "vitest/config";
import path from "node:path";
import { testDatabaseUrl } from "./tests/env";

const url = testDatabaseUrl();

export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: {
    environment: "node",
    globalSetup: ["./tests/global-setup.ts"],
    env: {
      DATABASE_URL: url,
      DIRECT_URL: url,
      AUTH_SECRET: "test-secret-test-secret-test-secret",
      CLINIC_UTC_OFFSET_HOURS: "3",
    },
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
