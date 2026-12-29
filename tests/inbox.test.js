import { expect, it } from "vitest";
import { browser, delivery, envelope, now } from "./browser.js";

async function opened(overrides) {
  const app = await browser({ linked: true, routes: { verify: () => delivery(overrides) } });
  await app.row().onclick();
  return app;
}

it("abre a entrega após confirmar a passkey", async () => {
  const app = await opened();
  expect(app.get("message").textContent).toBe("privada");
  expect(app.get("inbox").hidden).toBe(false);
});

it.each([now, now - 5, undefined, "inválido", now + 0.5])("bloqueia entrega com vencimento %s", async expires => {
  const app = await opened({ expires });
  expect(app.get("message").textContent).toBe("");
  expect(app.get("inbox").hidden).toBe(true);
  expect(app.feedback()).toMatch(/Confira a aprovação/);
});

it("remove conteúdo e linhas quando a aprovação é retirada", async () => {
  const app = await opened();
  app.routes.status = () => ({ envelope: envelope({ approved: false }) });
  await app.tick(5000);
  expect(app.get("reader").hidden).toBe(true);
  expect(app.get("message").textContent).toBe("");
  expect(app.row()).toBeNull();
});
