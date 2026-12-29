import { simulatePasskey } from "./fixtures";
import { accessible, expect, test } from "./fixtures";
import { checkQR } from "./qr";
import type { Locator, Page } from "@playwright/test";

async function mobilePanel(page: Page) {
  const account = {
    username: "teste-celular",
    server: "https://push.example.org:8443",
    topic: "entregas",
    ready: true,
  };
  const data: Record<string, unknown> = {
    health: { status: "ok", management: "enabled" },
    "me/topics": { admin: true, topics: [], server: account.server },
    "permissions/existing": { available: true, grants: [] },
    dashboard: { topics: 1, users: 1, sent: 0, errors: 0, urgent: 0 },
    "mobile-test": account,
    "mobile-test/password": { password: "synthetic-mobile" },
    "notifications/test": {
      status: 200,
      code: "SENT",
      latency_ms: 17,
      message: "Teste enviado.",
      action: "Confirme a entrega.",
    },
  };
  await page.route("**/runtime.json", (r) =>
    r.fulfill({
      json: {
        authentication: "passkey",
      },
    }),
  );
  await simulatePasskey(page);
  await page.route("**/api/v1/auth/finish", (r) =>
    r.fulfill({ json: { token: "fixture", id: "admin", name: "admin" } }),
  );
  const state = { reveals: 0, titles: [] as string[] };
  await page.route("**/api/v1/**", (r) => {
    if (r.request().url().includes("/auth/")) return r.fallback();
    const req = r.request();
    const path = req.url().split("/v1/")[1];
    if (path === "mobile-test/password") {
      expect(req.method()).toBe("POST");
      state.reveals++;
    }
    if (path === "notifications/test") {
      expect(req.postDataJSON().topic).toBe(account.topic);
      state.titles.push(req.postDataJSON().title);
      data.history = [
        {
          id: "sent",
          at: 1731210030,
          actor: "admin",
          action: "test",
          target: account.topic,
          result: "SENT",
        },
      ];
    }
    return r.fulfill({ json: data[path] ?? [] });
  });
  await page.goto("./");
  await expect(page.getByLabel(/Código de cadastro/)).toBeVisible();
  await expect(page.locator("body")).not.toContainText("notifications-test");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Entrar").click();
  const panel = page.getByRole("region", {
    name: "Teste de entrega no celular",
  });
  await expect(panel).toBeVisible();
  expect(state.reveals).toBe(0);
  return { state, account, button, panel };
}

test("teste móvel com dados personalizados e correlação do envio device_ok", async ({
  page,
}, info) => {
  test.setTimeout(60000);
  await page.addInitScript(() => {
    let value = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        async writeText(text: string) {
          value = text;
        },
        async readText() {
          return value;
        },
      },
    });
  });
  const { state, account, button, panel } = await mobilePanel(page);
  await expect(panel.locator("dd code")).toHaveText([
    account.server,
    account.username,
    "••••••••",
    account.topic,
  ]);
  await expect(panel.getByRole("link")).toHaveCount(1);
  await checkQR(
    page,
    "https://push.example.org:8443/notifications/push/?topic=entregas",
  );
  for (const [platform, expected, login] of [
    ["Android", "Usar outro servidor", "Login necessário"],
    ["iPhone", "Use another server", "Login required"],
  ]) {
    const section = panel.getByText("Configurar no " + platform);
    await expect(panel.getByText(expected)).toBeHidden();
    await section.click();
    await expect(panel.getByText(expected)).toBeVisible();
    await expect(panel.getByText(login)).toBeVisible();
    const guide = panel.locator("details[open]");
    await guide.screenshot({
      path:
        "output/playwright/guide-" +
        platform +
        "-" +
        info.project.name +
        ".png",
      animations: "disabled",
    });
    expect(await guide.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await section.click();
    await expect(panel.getByText(login)).toBeHidden();
  }
  await accessible(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "output/playwright/mobile-test-" + info.project.name + ".png",
    fullPage: true,
  });
  await button("Mostrar senha").click();
  await expect(button("Ocultar senha")).toBeVisible();
  expect(state.reveals).toBe(1);
  await button("Copiar Senha").click();
  expect(
    await page.evaluate(
      async () => (await navigator.clipboard.readText()) === "synthetic-mobile",
    ),
  ).toBe(true);
  expect(
    (await panel.locator("dd code").nth(2).textContent()) ===
      "synthetic-mobile",
  ).toBe(true);
  await button("Ocultar senha").click();
  await expect(button("Copiar Senha")).toBeDisabled();
  await button("Menu do usuário").click();
  await button("Ajuda").click();
  const dialog = page.getByRole("dialog");
  for (const value of [
    account.server,
    account.topic,
    account.username,
    "Enviar teste",
  ])
    await expect(dialog).toContainText(value);
  await expect(dialog.locator("strong").first()).toHaveCSS("display", "inline");
  await page.screenshot({
    path: "output/playwright/mobile-tutorial-" + info.project.name + ".png",
    animations: "disabled",
  });
  await button("Fechar").click();
  await button("Enviar teste").click();
  await expect(panel.getByRole("status")).toContainText("SENT");
  const [title] = state.titles;
  expect(title).toMatch(/^Teste [0-9a-f]{8}$/);
  await expect(panel.getByRole("status")).toContainText(title);
  await panel.screenshot({
    path: "output/playwright/mobile-diagnostic-" + info.project.name + ".png",
    style:
      '.mobile-test :is([aria-label="Mostrar senha"],.actions button,[role=status]) {outline: 3px solid #db6814;outline-offset: 2px;}',
    animations: "disabled",
  });
  await button("Mostrar senha").click();
  await expect(button("Ocultar senha")).toBeVisible();
  await button("Menu do usuário").click();
  await button("Sair").click();
  await expect(panel).toHaveCount(0);
  await expect(page.locator("body")).not.toContainText(account.username);
  expect(
    await page.evaluate(() => localStorage.length + sessionStorage.length),
  ).toBe(0);
});

test("leitor indisponível após atualizar device_offline", async ({ page }) => {
  const { button, panel, state } = await mobilePanel(page);
  await page.route("**/api/v1/mobile-test", (r) =>
    r.fulfill({ status: 503, json: {} }),
  );
  await button("Atualizar").click();
  await expect(page.getByRole("alert")).toContainText(
    "Teste de entrega no celular indisponível",
  );
  await expect(panel).toHaveCount(0);
  expect(state.reveals).toBe(0);
  expect(state.titles).toHaveLength(0);
});

test("revogação após revelar a senha device_revoked", async ({ page }) => {
  const { button, panel, account } = await mobilePanel(page);
  await button("Mostrar senha").click();
  await expect(button("Ocultar senha")).toBeVisible();
  account.ready = false;
  await button("Atualizar").click();
  await expect(panel).toContainText("Teste indisponível");
  await expect(panel.locator("dd code").nth(2)).toHaveText("••••••••");
  await expect(panel.locator("canvas")).toHaveCount(0);
  for (const name of ["Mostrar senha", "Copiar Senha", "Enviar teste"])
    await expect(button(name)).toBeDisabled();
});

const stores = [
  "https://apps.apple.com/br/app/ntfy/id1625396347",
  "https://play.google.com/store/apps/details?id=io.heckel.ntfy",
];
async function storeLinks(panel: Locator) {
  return panel
    .getByRole("link")
    .evaluateAll((links) => links.map((el) => el.getAttribute("href")));
}
test("assinatura e lojas exatas destination_ok", async ({ page }) => {
  const { panel } = await mobilePanel(page);
  await checkQR(
    page,
    "https://push.example.org:8443/notifications/push/?topic=entregas",
  );
  await checkQR(page);
  await expect(
    panel.getByRole("link", { name: /Abrir leitor web/ }),
  ).toHaveAttribute(
    "href",
    "https://push.example.org:8443/notifications/push/?topic=entregas",
  );
  await panel.getByText("Aplicativos nativos opcionais").click();
  expect((await storeLinks(panel)).slice(1)).toEqual(stores);
  expect(
    await storeLinks(page.getByRole("region", { name: "Aplicativo móvel" })),
  ).toEqual(stores);
});
test("detector de alteração do link de loja destination_store", async ({
  page,
}) => {
  const { panel } = await mobilePanel(page);
  await expect(
    panel.getByRole("link", { name: /Abrir leitor web/ }),
  ).toHaveAttribute(
    "href",
    "https://push.example.org:8443/notifications/push/?topic=entregas",
  );
  await panel.getByText("Aplicativos nativos opcionais").click();
  expect((await storeLinks(panel)).slice(1)).toEqual(stores);
  for (const link of (await panel.getByRole("link").all()).slice(1)) {
    await link.evaluate((el) =>
      el.setAttribute("href", "https://wrong.example.org"),
    );
    expect((await storeLinks(panel)).slice(1)).not.toEqual(stores);
  }
});
test("código correlacionado ao leitor simulado e histórico delivery_ok", async ({
  page,
}) => {
  const { button, panel, state, account } = await mobilePanel(page);
  for (let i = 0; i < 3; i++) {
    await button("Enviar teste").click();
    await expect.poll(() => state.titles.length).toBe(i + 1);
    await expect(panel.getByRole("status")).toContainText(state.titles[i]);
  }
  expect(new Set(state.titles).size).toBe(3);
  await button("Atualizar").click();
  const row = page
    .getByRole("region", { name: "Histórico de atividades" })
    .getByRole("row")
    .last();
  await expect(row).toContainText(account.topic);
  await expect(row).toContainText("Aceito pelo ntfy");
});
for (const fault of ["denied", "offline"]) {
  test(
    "repetição mal sucedida apaga o código anterior delivery_" + fault,
    async ({ page }) => {
      const { button, panel, state } = await mobilePanel(page);
      await button("Enviar teste").click();
      await expect(panel.getByRole("status")).toContainText("SENT");
      await page.route("**/api/v1/notifications/test", (r) =>
        fault === "denied"
          ? r.fulfill({
              json: {
                status: 403,
                code: "NTFY_HTTP",
                message: "Publicação recusada.",
                latency_ms: 4,
                action: "Confira.",
              },
            })
          : r.fulfill({ status: 503, json: { message: "private" } }),
      );
      await button("Enviar teste").click();
      await expect(panel.getByRole("alert")).toContainText(
        fault === "denied"
          ? "permissão de escrita"
          : "Não foi possível confirmar",
      );
      await expect(panel.getByRole("status")).toHaveCount(0);
      await expect(panel).not.toContainText(state.titles[0]);
      await expect(panel).not.toContainText("private");
      expect(state.titles).toHaveLength(1);
    },
  );
}

test("Configurações preserva os dados do ntfy e o guia fica no Dashboard", async ({
  page,
}) => {
  const { account, button } = await mobilePanel(page);
  const guide = page.getByRole("region", { name: "Aplicativo móvel" });
  await expect(guide).toBeVisible();
  await expect(guide).toContainText(account.server);
  await expect(guide).toContainText("Teste de entrega no celular");
  await expect(guide).not.toContainText("financeiro");
  const config = {
    url: account.server,
    topic: "geral-interno",
    grafana_topic: "alertas",
    deploy_topic: "versoes",
    mode: "basic",
    username: "publicador",
    priority: 3,
    timeout: 8,
  };
  await page.route("**/api/v1/config", (route) => {
    if (route.request().method() === "PUT") {
      expect(route.request().postDataJSON()).toEqual({
        ...config,
        priority: 4,
        timeout: 12,
        secret: "",
      });
      config.priority = 4;
      config.timeout = 12;
    }
    return route.fulfill({ json: { ...config, has_secret: true } });
  });
  await button("Configurações").click();
  await expect(guide).toHaveCount(0);
  for (const label of ["Grafana", "Deploy"])
    await expect(page.getByLabel(label, { exact: true })).toHaveCount(0);
  for (const [label, value] of [
    ["URL do servidor", config.url],
    ["Tópico padrão", config.topic],
    ["Usuário", config.username],
    ["Senha do ntfy", ""],
  ]) {
    const field = page.getByLabel(label, { exact: true });
    await expect(field).toHaveValue(value);
    await expect(field).toHaveJSProperty("readOnly", true);
  }
  await expect(page.getByLabel("Autenticação")).toBeDisabled();
  await page.getByLabel("Prioridade padrão").selectOption("4");
  await page.getByLabel("Tempo limite (s)").fill("12");
  await button("Salvar configuração").click();
  await expect(page.getByRole("status")).toContainText("Configuração salva");
  await expect(page.getByLabel("Tópico", { exact: true })).toBeEditable();
  await accessible(page);
  await button("Dashboard").click();
  await expect(guide).toBeVisible();
});

test("Configurações sem ntfy provisionado orienta o administrador", async ({
  page,
}) => {
  const { button } = await mobilePanel(page);
  await page.route("**/api/v1/config", (route) =>
    route.fulfill({ status: 404, json: { code: "NO_CONFIG" } }),
  );
  await button("Configurações").click();
  await expect(page.getByRole("alert")).toContainText(
    "O ntfy não está configurado",
  );
  await expect(button("Salvar configuração")).toHaveCount(0);
  await expect(button("Enviar teste")).toHaveCount(0);
});
