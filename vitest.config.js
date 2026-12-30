import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    reporters: [["json", { stdout: true }]],
    include: ["tests/**/*.test.js"],
    coverage: {
      reportOnFailure: true,
      include: ["frontend/standalone/push/{admin,sw}.js", "src/subscriber.js"],
      reporter: ["json-summary", "html"],
    },
  },
});
