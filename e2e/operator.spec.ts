import { simulatePasskey } from "./fixtures";
// e2e/operator.spec.ts
import { test, expect, accessible } from "./fixtures";
test("sessão, configuração e diagnóstico", async ({ page }) => {
  test.setTimeout(60000);
  let count = 0,
    expired = false;
  let saved: Record<string, unknown> | null = null;
  await page.route("**/runtime.json", (route) =>
    route.fulfill({
      json: { authentication: "passkey" },
    }),
  );
  await simulatePasskey(page);
  await page.route("**/api/v1/auth/finish", (route) =>
    route.fulfill({
      status: [400, 403][count++] ?? 200,
      json: { token: "test-only", id: "admin", name: "admin" },
    }),
  );
  await page.route("**/api/v1/config", (route) => {
    if (expired) return route.fulfill({ status: 401, json: {} });
    if (route.request().method() === "PUT") {
      const { secret, ...data } = route.request().postDataJSON();
      expect(secret === (saved ? "" : "fake-pass")).toBe(true);
      saved = { ...data, has_secret: true };
    }
    return route.fulfill({
      status: saved ? 200 : 404,
      json: saved ?? { code: "NO_CONFIG" },
    });
  });
  await page.route("**/api/v1/notifications/test", (route) =>
    route.fulfill({
      json: {
        status: 403,
        latency_ms: 42,
        code: "NTFY_HTTP",
        message: "Acesso negado.",
        action: "Revise a permissão.",
      },
    }),
  );
  await page.goto("./");
  const submit = (name: string) =>
    page.getByRole("button", { name, exact: true }).click();
  await submit("Entrar");
  await expect(page.getByRole("alert")).toContainText("inválida");
  await accessible(page);
  await submit("Entrar");
  await expect(page.getByRole("alert")).toContainText("Acesso negado");
  await expect(page.getByRole("alert")).not.toContainText("indisponível");
  await expect(page.getByLabel(/Código de cadastro/)).toHaveValue("");
  await expect(page.getByLabel(/Código de cadastro/)).toHaveValue("");
  await submit("Entrar");
  await page.getByLabel("URL do servidor").fill("https://push.example.org");
  await page.getByLabel("Autenticação").selectOption("bearer");
  await page.getByLabel("Token de acesso").fill("fake-pass");
  await submit("Salvar configuração");
  await expect(page.getByLabel("Token de acesso")).toHaveValue("");
  await page.getByLabel("Tópico padrão").fill("outro");
  await submit("Salvar configuração");
  await submit("Enviar teste");
  await expect(page.getByText(/403.*42 ms/)).toBeVisible();
  await expect(page.getByText(/Revise a permissão/)).toBeVisible();
  await accessible(page);
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        !localStorage.length &&
        !sessionStorage.length,
    ),
  ).toBeTruthy();
  expired = true;
  await submit("Salvar configuração");
  await expect(page.getByRole("alert")).toContainText("expirou");
  await expect(page.getByLabel(/Código de cadastro/)).toHaveValue("");
});
test("spa_ok single-spa monta, desmonta e remonta", async ({ page }) => {
  await page.route("**/runtime.json", (r) =>
    r.fulfill({
      json: { authentication: "passkey" },
    }),
  );
  await page.goto("./");
  await page.evaluate(async () => {
    const path = "/notifications/notifications.js";
    const app = await import(path);
    const domElement = document.createElement("div");
    document.body.append(domElement);
    const props = {
      name: "notifications",
      domElement,
      singleSpa: {},
      mountParcel: () => {},
    };
    await app.bootstrap(props);
    for (let i = 0; i < 2; i++) {
      await app.mount(props);
      await new Promise((resolve) => setTimeout(resolve, 200));
      if (!domElement.querySelector("input")) throw Error("Falha ao montar");
      await app.unmount(props);
      if (domElement.childElementCount) throw Error("Falha ao desmontar");
    }
  });
});

test("mantém o login visível quando a API está indisponível", async ({
  page,
}) => {
  await page.route("**/runtime.json", (route) =>
    route.fulfill({
      json: {
        authentication: "passkey",
      },
    }),
  );
  await page.route("**/api/v1/health", (route) =>
    route.fulfill({ status: 503 }),
  );
  await page.goto("./");
  await expect(page.getByRole("status")).toContainText("indisponível");
  await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
});

for (const fault of ["pending", "boundary"]) {
  test("spa_" + fault, async ({ page }) => {
    // Load only the lifecycle bundle. A second React root could consume the
    // simulated failure while its own QR effect is still starting.
    await page.route("**/notifications/", (route) =>
      route.fulfill({
        contentType: "text/html",
        body: '<!doctype html><body><div id="host"></div></body>',
      }),
    );
    await page.goto("./");
    await expect(page.locator("#host")).toBeAttached();
    await page.evaluate(async (fault) => {
      const path = "/notifications/notifications.js";
      const app = await import(path);
      const domElement = document.getElementById("host")!;
      const props = {
        name: "notifications",
        domElement,
        singleSpa: {},
        mountParcel: () => {},
      };
      const signals: AbortSignal[] = [];
      if (fault === "pending") {
        window.fetch = (_url, options) => {
          signals.push(options!.signal!);
          return new Promise(() => {});
        };
      } else {
        HTMLCanvasElement.prototype.getContext = () => {
          throw Error("render failed");
        };
      }
      await app.bootstrap(props);
      await app.mount(props);
      if (fault === "pending") {
        while (!signals.length)
          await new Promise((resolve) => setTimeout(resolve, 10));
        await app.unmount(props);
        if (
          !signals.every((signal) => signal.aborted) ||
          domElement.childElementCount
        )
          throw Error("Pending requests");
      }
    }, fault);
    if (fault === "boundary")
      await expect(
        page
          .locator("#host")
          .getByText("Falha na interface. Reabra Notifications."),
      ).toBeVisible();
  });
}
