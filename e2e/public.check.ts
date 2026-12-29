import { test, expect } from "@playwright/test";
import { checkQR } from "./qr";

const checkTutorial = process.env.NOTIFICATIONS_CHECK_TUTORIAL === "1";
const title = checkTutorial
  ? "public guide, QR and tutorial over HTTPS"
  : "public guide and QR over HTTPS";

test(title, async ({ page, context, baseURL }) => {
  await context.route("**/*", (route) => {
    const req = route.request();
    if (req.method() === "GET" && req.url().startsWith(baseURL!))
      return route.continue();
    return route.abort();
  });
  await context.routeWebSocket("**/*", (socket) => socket.close());
  const response = await page.goto("./#instalar-ntfy");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("listitem")).toHaveCount(5);
  await expect(page.getByRole("link", { name: /App Store/ })).toHaveAttribute(
    "href",
    "https://apps.apple.com/br/app/ntfy/id1625396347",
  );
  await expect(page.getByRole("link", { name: /Google Play/ })).toHaveAttribute(
    "href",
    "https://play.google.com/store/apps/details?id=io.heckel.ntfy",
  );
  await checkQR(page);
  if (!checkTutorial) return;
  await page.getByRole("button", { name: "Ajuda" }).click();
  const modal = page.getByRole("dialog", { name: "Tutorial de notificações" });
  await expect(modal.getByRole("progressbar")).toHaveAttribute("max", "11");
  await modal.getByLabel("Ir para a etapa").selectOption({ index: 10 });
  await modal.getByRole("button", { name: "Concluir" }).click();
  await expect(modal).toBeHidden();
});
