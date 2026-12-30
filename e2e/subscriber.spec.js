import { test, expect } from "@playwright/test";

test("orienta o administrador sem binding e recusa chamadas ao leitor", async ({
  page,
}) => {
  await page.goto("http://127.0.0.1:8790");
  await expect(
    page.getByRole("heading", { name: "Conecte o Private Topic" }),
  ).toBeVisible();
  for (const path of ["/reader.json", "/vault/enroll"]) {
    const response = await page.request.fetch("http://127.0.0.1:8790" + path, {
      method: path === "/reader.json" ? "GET" : "POST",
    });
    expect(response.status()).toBe(503);
    expect(response.headers()["cache-control"]).toBe("no-store");
  }
});

test("abre o PWA com o Worker vinculado e entrega os arquivos da instalação", async ({
  page,
}) => {
  const home = await page.goto("/?provider=https://api.example.org/");
  expect(home.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
  await expect(page).toHaveTitle("Private Messagens");
  await expect(page.locator("#install-state")).not.toContainText("Verificando");
  await expect(page.locator("#scan")).toBeHidden();
  for (const [path, type] of [
    ["/index.html", "text/html"],
    ["/sw.js", "javascript"],
    ["/app.webmanifest", "application/manifest+json"],
    ["/icon-192.png", "image/png"],
  ]) {
    const file = await page.request.get(path);
    expect(file.status()).toBe(200);
    expect(file.headers()["cache-control"]).toBe("no-cache");
    expect(file.headers()["content-type"]).toContain(type);
  }
  for (const path of ["/wrangler.jsonc", "/src/subscriber.js", "/README.md"])
    expect((await page.request.get(path)).status()).toBe(404);
});

test("consulta Reader e troca a sessão pelo vínculo via RPC", async ({
  request,
  baseURL,
}) => {
  const config = await request.get("/reader.json");
  expect(config.headers()["x-private-topic-server"]).toBe(
    "https://api.example.org",
  );
  expect((await config.json()).origin).toBe(baseURL);
  const response = await request.post("/vault/enroll", {
    headers: { Origin: baseURL, "X-Private-Session": "test" },
    data: { code: "example" },
  });
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({
    code: "example",
    origin: baseURL,
    hasSession: false,
  });
});

test("decodifica os ícones de instalação servidos pelo Worker", async ({
  page,
}) => {
  await page.goto("/");
  const dimensions = await page.evaluate(async () => {
    const manifest = await (
      await fetch(document.querySelector('link[rel="manifest"]').href)
    ).json();
    const apple = document.querySelector('link[rel="apple-touch-icon"]').href;
    return Promise.all(
      [apple, ...manifest.icons.map((icon) => icon.src)].map(async (src) => {
        const image = new Image();
        image.src = src;
        await image.decode();
        return [image.naturalWidth, image.naturalHeight];
      }),
    );
  });
  expect(dimensions).toEqual(
    expect.arrayContaining([
      [180, 180],
      [192, 192],
      [512, 512],
    ]),
  );
});
