import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  use: {
    baseURL: "http://127.0.0.1:8791",
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: [
    {
      command: "npm run dev -- --local --var TOPIC_ORIGIN:disabled --port 8790 --inspector-port 0",
      url: "http://127.0.0.1:8790",
    },
    {
      command:
        "npm run dev -- --local -c e2e/connected.jsonc -c e2e/reader.jsonc --port 8791 --inspector-port 0",
      url: "http://127.0.0.1:8791",
    },
  ],
});
