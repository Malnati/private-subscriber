import { accessible, expect, test } from "./fixtures";
import type { Page } from "@playwright/test";
import { pushLink } from "../src/frontend/pushLink";

const path = "./push/?topic=entregas";
test("link HTTPS preenche o servidor e o tópico no leitor deeplink_ok", async ({
  page,
  baseURL,
}, info) => {
  expect(pushLink("https://push.example.org:8443", "entregas")).toBe(
    "https://push.example.org:8443/notifications/push/?topic=entregas",
  );
  for (const origin of [
    "http://example.org",
    "https://u:p@example.org",
    "https://example.org/other",
  ])
    expect(() => pushLink(origin, "entregas")).toThrow();
  await page.goto(path);
  await expect(page.locator("#server")).toHaveValue(new URL(baseURL!).origin);
  await expect(page.locator("#topic")).toHaveValue("entregas");
  await expect(page.locator("#ios")).toBeVisible({
    visible: info.project.name === "iphone",
  });
  await expect(page.locator("link[rel=manifest]")).toHaveAttribute(
    "href",
    "./app.webmanifest?topic=entregas",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await accessible(page);
});
test("rejeita destinos ambíguos sem coletar credenciais deeplink_ambiguous", async ({
  page,
}) => {
  for (const query of [
    "../foo",
    "",
    "a&topic=b",
    "a&server=https://example.org",
    "a#token",
    "a".repeat(65),
  ]) {
    await page.goto("./push/?topic=" + query);
    await expect(page.locator("#invalid")).toBeVisible();
    await expect(page.locator("#access")).toBeHidden();
  }
});
test("valida permissão e lê somente eventos do tópico sem persistir a senha livefeed_ok", async ({
  page,
}) => {
  let allowed = false;
  await page.route("**/entregas/auth", (route) => {
    expect(route.request().headers().authorization).toBe(
      "Basic " + Buffer.from("leitor:fake-pass").toString("base64"),
    );
    return route.fulfill({
      status: allowed ? 200 : 403,
      json: { success: allowed },
    });
  });
  await page.route("**/entregas/json", (route) =>
    route.fulfill({
      contentType: "application/x-ndjson",
      body: [
        { event: "open" },
        { event: "message", topic: "entregas", message: "<b>Teste</b>" },
        { event: "message", topic: "outro", message: "Incorreto" },
      ]
        .map((row) => JSON.stringify(row) + "\n")
        .join(""),
    }),
  );
  await page.goto(path);
  await page.locator("#user").fill("leitor");
  for (allowed of [false, true]) {
    await page.locator("#password").fill("fake-pass");
    await page.locator("#submit").click();
    await expect(page.locator("#password")).toHaveValue("");
    if (!allowed)
      await expect(page.locator("#feedback")).toContainText("Acesso recusado");
  }
  await expect(page.locator("#message")).toHaveText("<b>Teste</b>");
  expect(page.url()).toMatch(/push\/\?topic=entregas$/);
  expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain(
    "fake-pass",
  );
  await page.locator("#disconnect").click();
  await expect(page.locator("#message")).toBeEmpty();
  await page.goto("./push/");
  await expect(page.locator("#topic")).toHaveValue("entregas");
});

test("sem QR anterior não há destino deeplink_empty", async ({ page }) => {
  await page.goto("./push/");
  await expect(page.locator("#invalid")).toBeVisible();
  await expect(page.locator("#access")).toBeHidden();
});
async function enter(page: Page) {
  await page.goto(path);
  await page.locator("#user").fill("leitor");
  await page.locator("#password").fill("fake-pass");
  await page.locator("#submit").click();
}
for (const fault of ["false", "invalid", "offline", "revoked"]) {
  test("falha de leitura livefeed_" + fault, async ({ page }) => {
    let reads = 0;
    await page.route("**/entregas/auth", (r) =>
      fault === "offline"
        ? r.abort()
        : r.fulfill({
            contentType: "application/json",
            body:
              fault === "invalid"
                ? "{"
                : JSON.stringify({ success: fault === "revoked" }),
          }),
    );
    await page.route("**/entregas/json", (r) => {
      reads++;
      return r.fulfill({ status: 403 });
    });
    await enter(page);
    await expect(page.locator("#feedback")).toContainText("[ERRO]");
    await expect(page.locator("#access")).toBeVisible();
    await expect(page.locator("#password")).toHaveValue("");
    expect(reads).toBe(fault === "revoked" ? 1 : 0);
    expect(
      await page.evaluate(() =>
        localStorage.getItem("notifications.push.last"),
      ),
    ).toBe(fault === "revoked" ? "entregas" : null);
  });
}

async function mockPush(page: Page, fault: string) {
  await page.addInitScript((fault) => {
    const subscription = {
      toJSON: () => ({
        endpoint: "https://push.example.org/subscription",
        keys: { auth: "device", p256dh: "public" },
      }),
      unsubscribe: async () => fault !== "local",
    };
    const registration = {
      scope: new URL("./", location.href).href,
      pushManager: {
        getSubscription: async () => (fault === "local" ? subscription : null),
        subscribe: async () => subscription,
      },
    };
    Object.defineProperty(navigator, "standalone", { value: true });
    Object.defineProperty(navigator, "serviceWorker", {
      value: {
        register: async () => registration,
        ready: Promise.resolve(registration),
        addEventListener: () => {},
      },
    });
    Object.defineProperty(window, "PushManager", { value: class {} });
    Object.defineProperty(window, "Notification", {
      value: {
        requestPermission: async () =>
          fault === "permission" ? "denied" : "granted",
      },
    });
  }, fault);
  await page.route("**/v1/config", (r) =>
    r.fulfill({ json: { enable_web_push: true, web_push_public_key: "QUJD" } }),
  );
  await page.route("**/entregas/auth", (r) =>
    r.fulfill({ json: { success: true } }),
  );
  await page.route("**/entregas/json", (r) =>
    r.fulfill({ body: '{"event":"open"}\n' }),
  );
  const methods: string[] = [];
  await page.route("**/v1/webpush", (r) => {
    const request = r.request();
    methods.push(request.method());
    const payload = {
      endpoint: "https://push.example.org/subscription",
      auth: "device",
    };
    if (request.method() === "POST") {
      expect(request.headers().authorization).toMatch(/^Basic /);
      expect(request.postDataJSON()).toEqual({
        ...payload,
        p256dh: "public",
        topics: ["entregas"],
      });
    } else {
      expect(request.headers().authorization).toBeUndefined();
      expect(request.postDataJSON()).toEqual(payload);
    }

    const failed =
      (fault === "server" && request.method() === "POST") ||
      (fault === "remote" && request.method() === "DELETE");
    return r.fulfill({
      status: failed ? 503 : 200,
      json: { success: !failed },
    });
  });
  return methods;
}
for (const fault of ["ok", "permission", "server"]) {
  test("registro Web Push webpush_" + fault, async ({ page }) => {
    const methods = await mockPush(page, fault);
    await enter(page);
    await expect(page.locator("#preview")).not.toBeChecked();
    await page.locator("#enable").click();
    await expect(page.locator("#feedback")).toContainText(
      fault === "ok" ? "[LOG]" : fault === "permission" ? "[AVISO]" : "[ERRO]",
    );
    await expect(page.locator("#active")).toBeVisible({
      visible: fault === "ok",
    });
    expect(methods).toEqual(fault === "permission" ? [] : ["POST"]);
    if (fault === "ok") {
      await page.locator("#enable").click();
      await expect.poll(() => methods.length).toBe(2);
    }
  });
}
for (const fault of ["ok", "local", "remote"]) {
  test("cancelamento Web Push unsubscribe_" + fault, async ({ page }) => {
    const methods = await mockPush(page, fault);
    if (fault === "local") await page.goto(path);
    else {
      await enter(page);
      await page.locator("#enable").click();
      await expect(page.locator("#active")).toBeVisible();
      await page.locator("#disconnect").click();
    }
    await page.locator("#remove").click();
    await expect(page.locator("#feedback")).toContainText(
      fault === "ok"
        ? "Assinatura cancelada"
        : fault === "local"
          ? "[ERRO]"
          : "[AVISO]",
    );
    await expect(page.locator("#active")).toBeVisible({
      visible: fault === "local",
    });
    expect(methods).toEqual(fault === "local" ? [] : ["POST", "DELETE"]);
  });
}
