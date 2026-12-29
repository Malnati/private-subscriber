import { accessible, expect, test, simulatePasskey } from "./fixtures";
import type { Page } from "@playwright/test";
const origin = "https://stage.example.org";
const stage = {
  environment: "homologacao",
  revision: "a".repeat(40),
  installation: "b".repeat(32),
  authentication: "passkey",
  panelOrigin: origin,
  ntfyUrl: "https://stage-push.example.org",
  rpId: "stage.example.org",
};
async function staging(page: Page, baseURL: string, fault?: string) {
  // All browser traffic stays inside the test fixture, including the mock HTTPS origin.
  await page.route(origin + "/notifications/**", async (route) => {
    const url = new URL(route.request().url());
    const asset = new URL(url.pathname, baseURL);
    await route.fulfill({ response: await page.request.get(asset.href) });
  });
  await page.route("**/runtime.json", (r) => r.fulfill({ json: stage }));
  await page.route("**/api/v1/health", (r) =>
    r.fulfill({
      json: {
        ...stage,
        status: "ok",
        management: "enabled",
        ...(fault === "api" && { revision: "f".repeat(40) }),
      },
    }),
  );
  await page.route("**/api/v1/auth/installation", (r) =>
    r.fulfill({ json: { ...stage, compatible: fault !== "incompatible" } }),
  );
  await simulatePasskey(page);
  await page.goto(
    origin +
      "/notifications/?ignored=private" +
      (fault === "activation" ? "#activate=" + "a".repeat(43) : ""),
  );
}
for (const fault of ["api", "incompatible"]) {
  test(
    "bloqueia o login incompatível " +
      fault +
      (fault === "api" ? " enterstage_incompatible" : ""),
    async ({ page, baseURL }) => {
      await staging(page, baseURL!, fault);
      await expect(page.getByRole("alert")).toContainText(
        "Configuração indisponível",
      );
      await expect(page.getByRole("button", { name: "Entrar" })).toBeDisabled();
      await expect(page.locator("body")).not.toContainText("push.example.test");
    },
  );
}

async function firstLogin(page: Page, baseURL: string) {
  await staging(page, baseURL);
  const state = { expired: false, calls: 0, token: "current", status: 200 };
  await page.route("**/api/v1/**", (r) => {
    const path = r.request().url().split("/v1/")[1];
    if (path === "auth/finish")
      return r.fulfill({
        status: state.status,
        json: {
          id: "operator",
          name: "Ana",
          token: state.token,
          message: "private-error",
        },
      });
    if (path.startsWith("auth/") || path === "health") return r.fallback();
    state.calls++;
    if (
      state.expired ||
      r.request().headers().authorization !== "Bearer current"
    )
      return r.fulfill({ status: 401, json: {} });
    const data: Record<string, unknown> = {
      "me/topics": { admin: true, topics: [], server: stage.ntfyUrl },
      "permissions/existing": { available: true, grants: [] },
      dashboard: { topics: 1, users: 1, sent: 0, errors: 0, urgent: 0 },
      "mobile-test": {
        server: stage.ntfyUrl,
        topic: "channel",
        username: "reader",
        ready: true,
      },
    };
    return r.fulfill({ json: data[path] ?? [] });
  });

  return {
    state,
    login: () => page.getByRole("button", { name: "Entrar" }).click(),
  };
}
for (const [scenario, status] of [
  ["enterstage_bad", 400],
  ["reentry_stale", 401],
  ["rotation_mismatch", 403],
] as const) {
  test(scenario, async ({ page, baseURL }) => {
    const { state, login } = await firstLogin(page, baseURL!);
    state.status = status;
    await page.getByLabel(/Código de cadastro/).fill("a".repeat(43));
    await login();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page.getByLabel(/Código de cadastro/)).toHaveValue("");
    await expect(page.locator("body")).not.toContainText("private-error");
    expect(state.calls).toBe(0);
  });
}
test("enterstage_ok", async ({ page, baseURL }) => {
  const { state, login } = await firstLogin(page, baseURL!);
  await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
  expect(state.calls).toBe(0);
  await page.getByLabel(/Código de cadastro/).fill("a".repeat(43));
  await login();
  await expect(
    page.getByRole("button", { name: "Menu do usuário" }),
  ).toBeVisible();
  await accessible(page);
});
test("rotation_length", async ({ page, baseURL }) => {
  await staging(page, baseURL!);
  for (const length of [42, 44, 64]) {
    await page.evaluate(
      (length) => (location.hash = "activate=" + "a".repeat(length)),
      length,
    );
    await expect(page.getByRole("alert")).toContainText("incompleto");
    await expect(
      page.getByRole("button", { name: "Ativar conta" }),
    ).toHaveCount(0);
  }
});
for (const source of ["link", "arquivo"]) {
  test("ativação por " + source, async ({ page, baseURL }) => {
    await staging(page, baseURL!);
    await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
    const link = origin + "/notifications/#activate=" + "a".repeat(43);
    if (source === "link")
      await page.evaluate((link) => (location.hash = new URL(link).hash), link);
    else
      await page.locator('input[type="file"]').setInputFiles({
        name: "ativacao.txt",
        mimeType: "text/plain",
        buffer: Buffer.from(link),
      });
    await expect(
      page.getByRole("button", { name: "Ativar conta" }),
    ).toBeEnabled();
    expect(new URL(page.url()).hash).toBe("");
    await page.getByRole("button", { name: "Cancelar convite" }).click();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
  });
}
test("rotation_ok", async ({ page, baseURL }) => {
  await page.clock.install();
  const { login } = await firstLogin(page, baseURL!);
  await login();
  await expect(
    page.getByRole("button", { name: "Menu do usuário" }),
  ).toBeVisible();
  await page.route("**/auth/rotate", (r) => {
    expect(r.request().headers().authorization).toBe("Bearer current");
    return r.fulfill({ json: { token: "rotated" } });
  });
  const rotated = page.waitForResponse("**/auth/rotate");
  await page.clock.fastForward(301000);
  await rotated;
  await page.getByRole("button", { name: "Menu do usuário" }).click();
  const out = page.waitForRequest("**/auth/logout");
  await page.getByRole("button", { name: "Sair" }).click();
  expect((await out).headers().authorization).toBe("Bearer rotated");
});
test("reentry_ok", async ({ page, baseURL }) => {
  const { login } = await firstLogin(page, baseURL!);
  for (let i = 0; i < 2; i++) {
    await login();
    await page.getByRole("button", { name: "Menu do usuário" }).click();
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page.getByRole("button", { name: "Entrar" })).toBeEnabled();
  }
});
test("reentry_expired", async ({ page, baseURL }) => {
  const { state, login } = await firstLogin(page, baseURL!);
  await login();
  const send = page.getByRole("button", { name: "Enviar teste", exact: true });
  await expect(send).toBeEnabled();
  state.expired = true;
  await send.click();
  await expect(page.getByRole("alert")).toContainText("sessão expirou");
  await expect(send).toHaveCount(0);
});
test("origem divergente impede QR destination_qr", async ({
  page,
  baseURL,
}) => {
  const { login } = await firstLogin(page, baseURL!);

  await page.route("**/api/v1/mobile-test", (r) =>
    r.fulfill({
      json: {
        server: "https://other.example.org",
        topic: "channel",
        username: "reader",
        ready: true,
      },
    }),
  );
  await login();
  await expect(page.getByRole("alert")).toContainText("Servidor incompatível");
  await expect(page.getByRole("img", { name: /assinar o tópico/ })).toHaveCount(
    0,
  );
  await expect(page.locator("body")).not.toContainText("other.example.org");
});
for (const fault of ["ok", "focus", "overflow"]) {
  test(
    "teclado em tela estreita keyboard_" + fault,
    async ({ page, baseURL }) => {
      await page.setViewportSize({ width: 320, height: 550 });
      await staging(page, baseURL!);
      const field = page.getByLabel(/Código de cadastro/);
      const help = page.getByRole("button", { name: "Ajuda" });
      const modal = page.getByRole("dialog");
      await field.fill("admin");
      await field.press("Shift+Tab");
      await expect(help).toBeFocused();
      await help.press("Enter");
      await expect(modal.getByRole("combobox")).toBeFocused();
      if (fault === "overflow") {
        await modal.getByRole("combobox").selectOption("7");
        await expect(modal).toContainText(stage.ntfyUrl);
        expect(
          await modal.evaluate((el) => el.scrollWidth <= el.clientWidth),
        ).toBe(true);
        await expect(
          modal.getByRole("button", { name: "Fechar" }),
        ).toBeEnabled();
      }
      if (fault === "focus") await page.keyboard.press("Escape");
      else await modal.getByRole("button", { name: "Fechar" }).press("Enter");
      await expect(modal).toBeHidden();
      await expect(help).toBeFocused();
      await page.keyboard.press("Tab");
      await expect(field).toBeFocused();
      await expect(field).toHaveValue("admin");
    },
  );
}
