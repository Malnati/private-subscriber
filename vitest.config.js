import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.js"],
    coverage: {
      reportOnFailure: true,
      include: ["frontend/standalone/push/{admin,sw}.js"],
      reporter: ["json-summary", "html"],
    },
  },
});
