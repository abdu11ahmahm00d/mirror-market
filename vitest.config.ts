import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    dir: "04_BUILD/tests",
    environment: "node",
  },
});