import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    env: {
      VITE_NOTIFICATIONS_SITE: "https://portal.example.test",
      VITE_NOTIFICATIONS_PUSH: "https://push.example.test",
    },
    testTimeout: 15000,
    environment: "jsdom",
    include: ["tests/**/*.test.tsx"],
    reporters: ["default", ["junit", { outputFile: "output/frontend.xml" }]],
    coverage: {
      provider: "v8",
      include: ["src/frontend/**/*.tsx"],
      reportsDirectory: "output/frontend",
      reporter: ["text", "html", "lcov", "json-summary"],
      thresholds: { lines: 90, branches: 85 },
    },
  },
});
