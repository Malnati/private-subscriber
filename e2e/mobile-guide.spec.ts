import { simulatePasskey } from "./fixtures";
// e2e/mobile-guide.spec.ts
import { type Page } from "@playwright/test";
import { expect, test, accessible } from "./fixtures";
import { checkQR } from "./qr";

async function checkGuide(page: Page, name: string) {
  const guide = page.getByRole("region", { name });
  await expect(guide.getByRole("listitem")).toHaveCount(5);
  await expect(guide.getByRole("link", { name: /App Store/ })).toHaveAttribute(
    "href",
    "https://apps.apple.com/br/app/ntfy/id1625396347",
  );
  await expect(
    guide.getByRole("link", { name: /Google Play/ }),
  ).toHaveAttribute(
    "href",
    "https://play.google.com/store/apps/details?id=io.heckel.ntfy",
  );
  await checkQR(page);
  await checkClipboard(page, name);
}

async function checkClipboard(page: Page, name: string) {
  const guide = page.getByRole("region", { name });
  const button = guide.getByRole("button", {
    name: "Copiar Tópico de exemplo",
  });
  await button.click();
  await expect(button).toHaveText("Copiado");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "financeiro",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("o guia público abre pela âncora mesmo sem API ou runtime", async ({
  page,
}) => {
  await page.route("**/runtime.json", (route) => route.abort());
  await page.route("**/api/**", (route) => route.fulfill({ status: 503 }));
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await page.goto("./#instalar-ntfy");
  await expect(page.getByRole("alert")).toContainText(
    "Configuração indisponível",
  );
  await expect(page.getByRole("region")).toBeFocused();
  await expect(page.getByRole("link", { name: /App Store/ })).toBeInViewport();
  await page.getByRole("button", { name: "Copiar Tópico de exemplo" }).click();
  await expect(page.getByText(/copie manualmente/)).toBeVisible();
});

test("instalação do ntfy no login e no painel", async ({
  page,
  context,
  browserName,
}, info) => {
  test.setTimeout(90000);
  if (browserName === "webkit") {
    await page.addInitScript(() => {
      let value = "";
      Object.defineProperty(navigator, "clipboard", {
        value: {
          writeText: async (text: string) => {
            value = text;
          },
          readText: async () => value,
        },
      });
    });
  } else await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.route("**/runtime.json", (route) =>
    route.fulfill({
      json: { authentication: "passkey" },
    }),
  );
  await page.route("**/api/v1/health", (route) =>
    route.fulfill({ json: { status: "ok" } }),
  );
  await simulatePasskey(page);
  await page.route("**/api/v1/auth/finish", (route) =>
    route.fulfill({
      json: { token: "test-only", id: "operator", name: "admin" },
    }),
  );
  await page.route("**/api/v1/config", (route) =>
    route.fulfill({
      json: {
        url: "https://push.example.test",
        mode: "basic",
        username: "exemplo",
        has_secret: true,
        topic: "notifications-test",
        grafana_topic: "grafana",
        deploy_topic: "deploy",
        priority: 3,
        timeout: 8,
      },
    }),
  );
  await page.route("**/api/v1/notifications/test", (route) => {
    expect(route.request().postDataJSON().topic).toBe("notifications-test");
    return route.fulfill({
      json: {
        status: 200,
        code: "SENT",
        latency_ms: 12,
        message: "Teste enviado.",
        action: "Confirme a entrega.",
      },
    });
  });

  await page.goto("./");
  await page.getByRole("link", { name: "Instalar o ntfy no celular" }).click();
  await expect(page.getByRole("region")).toBeInViewport();
  await page.screenshot({
    path: `output/playwright/login-${info.project.name}.png`,
    fullPage: true,
  });
  await checkGuide(page, "Receba notificações no seu celular");
  await accessible(page);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByLabel("URL do servidor")).toHaveValue(
    "https://push.example.test",
  );
  await expect(page.getByRole("region")).toContainText("Enviar teste");
  await page.screenshot({
    path: `output/playwright/painel-${info.project.name}.png`,
    fullPage: true,
  });
  await checkGuide(page, "Aplicativo móvel");
  await accessible(page);
  await page.getByLabel("Tópico", { exact: true }).fill("notifications-test");
  await page.getByRole("button", { name: "Enviar teste" }).click();
  await expect(page.getByRole("status")).toContainText("Teste enviado.");
});

for (const fault of ["ok", "api", "runtime"]) {
  test("guide_" + fault, async ({ page }) => {
    await page.route("**/runtime.json", (r) =>
      fault === "runtime"
        ? r.abort()
        : r.fulfill({
            json: { authentication: "passkey" },
          }),
    );
    await page.route("**/api/v1/health", (r) =>
      fault === "api" ? r.abort() : r.fulfill({ json: { status: "ok" } }),
    );
    await page.goto("./#instalar-ntfy");
    if (fault !== "ok")
      await expect(
        page.getByRole(fault === "api" ? "status" : "alert"),
      ).toContainText("indisponível");
    else
      await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
    await expect(page.getByRole("listitem")).toHaveCount(5);
    await expect(page.getByRole("region")).toBeFocused();
  });
}

for (const fault of ["ok", "offline", "api"]) {
  test("qr_" + fault, async ({ page }) => {
    await page.route("**/api/v1/health", (r) =>
      r.fulfill({
        status: fault === "api" ? 503 : 200,
        json: { status: "ok" },
      }),
    );
    await page.route("**/runtime.json", (r) =>
      r.fulfill({ json: { authentication: "passkey" } }),
    );
    await page.goto("./");
    if (fault === "api")
      await expect(page.getByRole("status")).toContainText("indisponível");
    if (fault === "offline") {
      await page.evaluate(async () => {
        const path = "/notifications/notifications.js";
        const app = await import(path);
        window.fetch = async () => {
          throw new TypeError("offline");
        };
        const domElement = document.createElement("div");
        document.body.replaceChildren(domElement);
        const props = {
          name: "offline",
          domElement,
          singleSpa: {},
          mountParcel: () => {},
        };
        await app.bootstrap(props);
        await app.mount(props);
      });
    }
    await checkQR(page);
  });
}
for (const store of ["apple", "google"]) {
  for (const fault of ["ok", "unavailable", "interrupted"]) {
    test(store + "_" + fault, async ({ page, context }) => {
      const host = store === "apple" ? "apps.apple.com" : "play.google.com";
      const link = page.getByRole("link", {
        name: store === "apple" ? /App Store/ : /Google Play/,
      });
      await context.route("https://" + host + "/**", (r) =>
        fault === "interrupted"
          ? r.abort()
          : r.fulfill({ status: fault === "ok" ? 200 : 503, body: "store" }),
      );
      await page.goto("./");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
      const event =
        fault === "interrupted"
          ? context.waitForEvent(
              "requestfailed",
              (r) => new URL(r.url()).hostname === host,
            )
          : context.waitForEvent(
              "response",
              (r) => new URL(r.url()).hostname === host,
            );
      await link.click();
      const result = await event;
      if ("status" in result)
        expect(result.status()).toBe(fault === "ok" ? 200 : 503);
      else expect(result.failure()).toBeTruthy();
      await expect(page.getByRole("listitem")).toHaveCount(5);
    });
  }
}
