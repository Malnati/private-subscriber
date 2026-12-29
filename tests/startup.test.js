import { expect, it, vi } from "vitest";
import { browser, device, header, reject, server } from "./browser.js";

const search = `?provider=${server}/`;

it("salva o servidor do link, limpa a URL e aguarda o convite", async () => {
  const app = await browser({ server, search });
  expect(app.indexedDB.data.get("server")).toBe(server);
  expect(app.feedback()).toContain("Servidor configurado: " + server);
  expect(app.window.location.search).toBe("");
  expect(app.get("code").value).toBe("");
  expect(app.calls.map((c) => c.name)).toEqual([
    "reader.json",
    "app-start",
    "app-finish",
  ]);
});

it.each([undefined, "https://outro.example"])(
  "recusa o link se o servidor anunciado for %s",
  async (address) => {
    const app = await browser({ server: address, search });
    expect(app.indexedDB.store.put).not.toHaveBeenCalled();
    expect(app.feedback()).toContain("Servidor indisponível");
  },
);

it.each([
  { search: "?provider=https://outro.example/" },
  { search: search + "&provider=https://outro.example/" },
  { search, linked: true },
  { search, stored: { server } },
  { search, stored: { server: "https://outro.example" } },
])(
  "ignora outro provedor e preserva vínculos e configurações %#",
  async (options) => {
    const app = await browser({ server, ...options });
    expect(app.indexedDB.store.put).not.toHaveBeenCalled();
  },
);

it("inicia sem credenciais, cria a loja e registra o worker na raiz", async () => {
  const app = await browser();
  expect(app.fetch).toHaveBeenNthCalledWith(1, "/reader.json", {
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
  });
  expect(app.indexedDB.open).toHaveBeenCalledWith("cofre", 1);
  expect(app.indexedDB.db.createObjectStore).toHaveBeenCalledWith("local");
  expect(app.navigator.serviceWorker.register).toHaveBeenCalledWith("/sw.js", {
    scope: "/",
    updateViaCache: "none",
  });
  expect(app.get("pairing").hidden).toBe(false);
  expect(app.get("scan").hidden).toBe(false);
  expect(app.get("reader").hidden).toBe(true);
});

it.each([
  ["HTTP", { routes: { "reader.json": () => null } }],
  ["rede", { routes: { "reader.json": reject } }],
  ["origem", { config: { origin: "https://outro.example" } }],
  ["RP", { config: { rpId: "outro.example" } }],
  ["banco", { config: { storage: "" } }],
  ["iframe", { embedded: true }],
  ["HTTPS", { window: { isSecureContext: false } }],
  ["WebAuthn", { window: { PublicKeyCredential: undefined } }],
  ["abertura", { dbFailure: "open" }],
  ["transação abortada", { dbFailure: "abort" }],
  ["transação indisponível", { dbFailure: "transaction" }],
  ["dispositivo divergente", { linked: true, newDevice: "outro" }],
])(
  "bloqueia a inicialização após falha de %s, inclusive ao voltar à página",
  async (_, options) => {
    const app = await browser(options);
    app.event(app.window, "pageshow");
    await app.tick(5000);
    expect(app.feedback()).toMatch(/Verifique a origem/);
    expect(app.get("pairing").hidden).toBe(true);
    expect(app.get("scan").hidden).toBe(true);
    expect(app.requests("status")).toHaveLength(0);
    expect(app.navigator.serviceWorker.register).not.toHaveBeenCalled();
    if (options.dbFailure === "transaction")
      expect(app.indexedDB.db.close).toHaveBeenCalledOnce();
  },
);

it("reutiliza o servidor anunciado sem enviar o cabeçalho para reader.json", async () => {
  const app = await browser({
    linked: true,
    newDevice: device.id,
    server,
    stored: { server },
  });
  expect(app.calls[0].init.headers).toBeUndefined();
  expect(app.window.sessionStorage.length).toBe(0);
  expect(app.requests("status")[0]).toMatchObject({
    body: { device: device.id },
    init: {
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      mode: "same-origin",
      redirect: "error",
      referrerPolicy: "origin",
      headers: {
        [header]: server,
        "X-Private-Session": "s".repeat(43),
        "Content-Type": "application/json",
      },
    },
  });
});

it.each([undefined, "https://outro.example"])(
  "interrompe o acesso se o servidor anunciado for %s",
  async (address) => {
    const app = await browser({
      linked: true,
      server: address,
      stored: { server },
    });
    expect(app.feedback()).toMatch(/Confira o endereço/);
    expect(app.calls).toHaveLength(1);
    expect(app.get("reader").hidden).toBe(true);
  },
);

it.each([{ worker: false }, { register: vi.fn(reject) }])(
  "mantém acesso à caixa sem worker %#",
  async (options) => {
    const app = await browser({ ...options, linked: true });
    expect(app.get("push-info").textContent).toMatch(/ler pela caixa/);
    expect(app.row()).not.toBeNull();
  },
);

it("oferece a instalação uma vez e orienta a abrir pelo ícone", async () => {
  const app = await browser({ standalone: false });
  const prompt = vi.fn(async () => ({ outcome: "accepted" }));
  app.event(app.window, "beforeinstallprompt", { prompt });
  expect(app.get("install").hidden).toBe(false);
  await app.click("install");
  app.event(app.window, "appinstalled");
  app.event(app.window, "beforeinstallprompt", { prompt });
  expect(prompt).toHaveBeenCalledOnce();
  expect(app.get("install").hidden).toBe(true);
  expect(app.feedback()).toMatch(/Abra o app pelo/);
});

it.each([
  [() => ({ outcome: "dismissed" }), /cancelada/],
  [reject, /indisponível/],
])(
  "orienta a instalação manual se o diálogo falhar %#",
  async (prompt, message) => {
    const app = await browser({ standalone: false });
    app.event(app.window, "beforeinstallprompt", { prompt });
    await app.click("install");
    expect(app.get("install").hidden).toBe(true);
    expect(app.feedback()).toMatch(message);
    expect(app.feedback()).toMatch(/menu do navegador/);
  },
);

it.each([true, false])(
  "ignora evento de instalação sem prompt ou em modo instalado %s",
  async (standalone) => {
    const app = await browser({ standalone });
    app.event(app.window, "beforeinstallprompt", {
      prompt: standalone ? vi.fn() : null,
    });
    expect(app.get("install").hidden).toBe(true);
  },
);

it("oferece Private Messagens ao instalar e mantém a identidade do aplicativo", async () => {
  const { readFileSync } = await import("node:fs");
  const app = await browser({ standalone: false });
  const manifest = JSON.parse(
    readFileSync(
      new URL("../frontend/standalone/push/app.webmanifest", import.meta.url),
      "utf8",
    ),
  );
  expect(manifest).toMatchObject({
    name: "Private Messagens",
    short_name: "Private Messagens",
    id: "./",
    scope: "./",
    start_url: "./",
    display: "standalone",
  });
  expect(app.document.title).toBe("Private Messagens");
  expect(
    app.document.querySelector('link[rel="manifest"]').getAttribute("href"),
  ).toBe("./app.webmanifest");
});
it.each(["apple-mobile-web-app-title", "application-name"])(
  "evita o nome Admin ao usar o fallback %s",
  async (name) => {
    const app = await browser({ standalone: false });
    expect(
      app.document.querySelector('meta[name="' + name + '"]')?.content,
    ).toBe("Private Messagens");
  },
);
