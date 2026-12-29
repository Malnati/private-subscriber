import { simulatePasskey } from "./fixtures";
import { accessible, expect, test } from "./fixtures";

test("tutorial do primeiro acesso à entrega no celular tutorial_ok", async ({
  page,
}, info) => {
  test.setTimeout(60000);
  await page.route("**/runtime.json", (route) => route.abort());
  await page.route("**/api/**", (route) => route.fulfill({ status: 503 }));
  await page.goto("./");
  const launch = page.getByRole("button", { name: "Ajuda" });
  const modal = page.getByRole("dialog", { name: "Tutorial de notificações" });
  const progress = modal.getByRole("progressbar", {
    name: "Progresso do tutorial",
  });
  const previous = modal.getByRole("button", { name: "Anterior" });
  const next = modal.getByRole("button", { name: "Próximo" });
  await expect(
    page.getByRole("button", { name: "Menu do usuário" }),
  ).toBeHidden();
  await launch.press("Enter");
  await expect(modal).toBeVisible();
  await expect(modal.getByLabel("Ir para a etapa")).toBeFocused();
  await expect(previous).toBeDisabled();
  await expect(progress).toHaveAttribute("max", "11");
  await accessible(page);
  await page.screenshot({
    path: "output/playwright/tutorial-" + info.project.name + ".png",
  });
  await next.click();
  await previous.click();
  const steps = [
    ["Conheça o painel", "cadastre uma passkey", "Financeiro"],
    ["Crie o tópico Financeiro", "Salvar tópico"],
    ["Convide Ana", "Gerar convite"],
    ["Ative a conta", "Ativar conta"],
    ["Associe Ana ao tópico", "Leitura"],
    ["Sincronize as permissões", "Sincronizar"],
    ["Instale o ntfy", "Google Play", "App Store"],
    ["Configure o servidor", "o endereço exibido em Meus tópicos"],
    ["Consulte a credencial", "Consultar credencial do dispositivo"],
    ["Assine o tópico", "financeiro", "QR Code"],
    ["Confirme a notificação", "Testar"],
  ];
  for (const [index, [title, ...instructions]] of steps.entries()) {
    if (index) await next.click();
    await expect(modal.getByRole("heading")).toHaveText(title);
    await expect(modal.getByText(`Etapa ${index + 1} de 11`)).toBeVisible();
    await expect(progress).toHaveAttribute("value", String(index + 1));
    await expect(modal.getByRole("img")).toBeVisible();
    for (const instruction of instructions)
      await expect(
        modal.locator("p").filter({ hasText: instruction }).first(),
      ).toBeVisible();
    expect(await modal.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
  await modal.getByRole("button", { name: "Concluir" }).click();
  await expect(modal).toBeHidden();
  await expect(launch).toBeFocused();
  await launch.click();
  await expect(modal.getByRole("heading")).toHaveText(steps[0][0]);
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(launch).toBeFocused();
});

test("menu do usuário, ajuda por teclado e encerramento da sessão tutorial_menu", async ({
  page,
  isMobile,
}, info) => {
  test.setTimeout(60000);
  const identity = "ana.financeiro.operacoes@example.org";
  await page.route("**/runtime.json", (route) =>
    route.fulfill({
      json: {
        authentication: "passkey",
      },
    }),
  );
  await simulatePasskey(page);
  await page.route("**/api/v1/auth/finish", (route) =>
    route.fulfill({ json: { token: "test-only", id: "ana", name: identity } }),
  );
  await page.route("**/api/v1/health", (route) =>
    route.fulfill({ json: { status: "ok", management: "enabled" } }),
  );
  await page.route("**/api/v1/me/topics", (route) =>
    route.fulfill({
      json: {
        admin: false,
        topics: [
          { name: "Financeiro", topic: "financeiro", access: "read-only" },
        ],
        server: "https://push.example.org",
      },
    }),
  );
  await page.goto("./");
  const login = page.getByRole("button", { name: "Entrar" });
  await login.click();
  await expect(
    page.getByRole("heading", { name: "Meus tópicos" }),
  ).toBeVisible();
  const menu = page.getByRole("button", { name: "Menu do usuário" });
  const topic = page.getByText("Financeiro", { exact: true });
  await expect(topic).toBeVisible();
  const help = page.getByRole("button", { name: "Ajuda" });
  const logout = page.getByRole("button", { name: "Sair" });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(help).toBeHidden();
  await expect(logout).toBeHidden();
  await menu.press("Enter");
  await expect(menu).toHaveAttribute("aria-expanded", "true");
  await expect(page.getByText(identity, { exact: true })).toBeVisible();
  await expect(help).toBeInViewport();
  await expect(logout).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await accessible(page);
  await page.screenshot({
    path: `output/playwright/menu-${info.project.name}.png`,
  });
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(logout).toBeHidden();
  await menu.click();
  await page.getByRole("banner").click({ position: { x: 2, y: 2 } });
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await menu.press("Space");
  if (isMobile) await help.tap();
  else {
    await page.keyboard.press("Tab");
    await expect(help).toBeFocused();
    await page.keyboard.press("Enter");
  }
  const modal = page.getByRole("dialog", { name: "Tutorial de notificações" });
  await expect(modal).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  if (isMobile) {
    await menu.tap();
    await logout.tap();
  } else {
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Tab");
    await expect(logout).toBeFocused();
    await page.keyboard.press("Enter");
  }
  await expect(login).toBeEnabled();
  await expect(menu).toBeHidden();
  await expect(page.getByText(identity)).toHaveCount(0);
  await expect(topic).toHaveCount(0);
  await expect(page.getByLabel(/Código de cadastro/)).toHaveValue("");
  await expect(help).toBeVisible();
  await page.reload();
  await expect(login).toBeEnabled();
  await expect(menu).toBeHidden();
});
