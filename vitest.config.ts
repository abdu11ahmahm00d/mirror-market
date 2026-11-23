import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["04_BUILD/**/*.test.ts"],
    environment: "node",
    testTimeout: 60000,
  },
});