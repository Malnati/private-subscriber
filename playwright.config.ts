// playwright.config.ts
import { defineConfig, devices } from "@playwright/test";
const port = Number(process.env.PW_NOTIFICATIONS_PORT ?? 5187);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("Porta de teste inválida");
const baseURL = `http://127.0.0.1:${port}/notifications/`;
export default defineConfig({
  testDir: "e2e",
  workers: process.env.NOTIFICATIONS_SERIAL === "1" ? 1 : 3,
  reporter: [
    ["list"],
    ["junit", { outputFile: "output/browser.xml" }],
    ["html", { outputFolder: "output/browser", open: "never" }],
  ],
  use: {
    baseURL,
    serviceWorkers: "block",
  },
  projects: [
    { name: "desktop", use: devices["Desktop Chrome"] },
    { name: "webkit", use: devices["Desktop Safari"] },
    { name: "mobile", use: devices["Pixel 5"] },
    { name: "iphone", use: devices["iPhone 14"] },
  ],
  webServer: {
    command: `npm run build && vite preview --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    timeout: 120000,
  },
});
