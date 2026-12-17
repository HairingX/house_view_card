import { defineConfig } from "vitest/config";

const version = process.env.CARD_VERSION ?? "0.0.0";
// A test build may run beside the installed card under a tag of its own.
const tag = process.env.CARD_TAG ?? "house-view-card";

export default defineConfig({
  define: {
    __CARD_VERSION__: JSON.stringify(version),
    __CARD_TAG__: JSON.stringify(tag),
  },
  build: {
    lib: {
      entry: "src/index.ts",
      formats: ["es"],
      fileName: () => "house_view_card.js",
    },
    target: "es2022",
    // Vite keeps whitespace in a library's ES module for the bundlers that consume it; this one
    // is loaded by the browser as it is.
    rolldownOptions: { output: { minify: true, comments: false } },
    sourcemap: false,
    emptyOutDir: true,
  },
  test: {
    environment: "happy-dom",
    include: ["tests/**/*.test.ts"],
    setupFiles: ["tests/setup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      reporter: ["text", "html"],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
});
