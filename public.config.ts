import { defineConfig } from "@playwright/test";
const site = process.env.NOTIFICATIONS_SITE;
if (!site || !site.startsWith("https://") || new URL(site).origin !== site)
  throw Error("Configure NOTIFICATIONS_SITE.");
export default defineConfig({
  testDir: "e2e",
  testMatch: "public.check.ts",
  retries: 0,
  reporter: [["list"], ["junit", { outputFile: "output/public-browser.xml" }]],
  use: {
    serviceWorkers: "block",
    baseURL: site + "/notifications/",
  },
});
