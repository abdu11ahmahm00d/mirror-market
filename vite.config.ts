import { defineConfig } from "vite";

export default defineConfig({
  root: "04_BUILD/ui",
  build: {
    outDir: "../../dist/ui",
    emptyOutDir: true,
  },
});
