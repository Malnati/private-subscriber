import { simulatePasskey } from "./fixtures";
import { test, expect, accessible } from "./fixtures";

test("gestão de tópicos e permissões preserva a edição ao fechar a ajuda tutorial_cancel", async ({
  page,
}, info) => {
  test.setTimeout(60000);
  const operator = {
    id: "ana",
    name: "Ana Moura",
    email: "ana@example.org",
    admin: false,
    active: true,
    expires: null,
  };
  const data: Record<string, unknown> = {
    health: { status: "ok", management: "enabled" },
    "me/topics": {
      admin: true,
      topics: [],
      server: "https://push.example.org",
    },
    "permissions/existing": { available: true, grants: [] },
    dashboard: { topics: 3, users: 1, sent: 4, errors: 0, urgent: 0 },
    topics: ["Infraestrutura", "Financeiro", "Backup"].map((name) => ({
      name,
      topic: name.toLowerCase(),
      priority: 3,
      description: "",
      active: true,
      managed: true,
    })),
    users: [operator],
    permissions: [],
    applications: [],
    history: [],
    audit: [],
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
  let changed = false;
  await page.route("**/api/v1/**", (r) => {
    if (r.request().url().includes("/auth/")) return r.fallback();
    const resource = r.request().url().split("/v1/")[1];
    if (r.request().method() === "PUT") {
      const [row] = r.request().postDataJSON();
      expect(row).toEqual({
        member: "ana",
        topic: "financeiro",
        access: "read-only",
      });
      data.permissions = [
        {
          ...row,
          principal: "ana",
          desired: row.access,
          applied: row.access,
          failed: false,
        },
      ];
      changed = true;
    }
    return r.fulfill({ json: data[resource] });
  });
  await page.goto("./");
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("button", { name: "Tópicos", exact: true }).click();
  await page.getByRole("button", { name: "Novo tópico" }).click();
  await expect(page.getByLabel("Identificador")).toBeVisible();
  await page.getByLabel("Identificador").fill("alertas");
  const menu = page.getByRole("button", { name: "Menu do usuário" });
  await menu.click();
  await page.getByRole("button", { name: "Ajuda" }).click();
  await page.getByLabel("Ir para a etapa").selectOption({ index: 1 });
  await expect(page.getByRole("dialog")).toContainText("Salvar tópico");
  await page.getByRole("button", { name: "Fechar" }).click();
  await expect(menu).toBeFocused();
  await expect(menu).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByLabel("Identificador")).toHaveValue("alertas");
  await accessible(page);
  await page.getByRole("button", { name: "Permissões" }).click();
  await page.getByLabel("Ana Moura · Financeiro").selectOption("read-only");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "Salvar permissões (1)" }).click();
  await expect(page.getByText("Efetivo · Leitura")).toBeVisible();
  expect(changed).toBe(true);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await accessible(page);
  await page.screenshot({
    path: "output/playwright/topics-" + info.project.name + ".png",
    fullPage: true,
  });
});
