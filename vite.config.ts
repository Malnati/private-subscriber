// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
const { VITE_NOTIFICATIONS_SITE: site, VITE_NOTIFICATIONS_PUSH: push } =
  process.env;
if (
  (site || push) &&
  (!site ||
    !push ||
    site === push ||
    [site, push].some(
      (value) =>
        !value.startsWith("https://") || new URL(value).origin !== value,
    ))
)
  throw Error("Configure duas origens HTTPS distintas.");
export default defineConfig({
  base: "/notifications/",
  publicDir: "src/frontend/standalone",
  plugins: [react()],
  build: {
    rollupOptions: {
      preserveEntrySignatures: "strict",
      input: {
        index: "index.html",
        notifications: "src/frontend/notifications.lifecycle.tsx",
      },
      output: { entryFileNames: "[name].js" },
    },
  },
});
