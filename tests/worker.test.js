import { afterEach, expect, it, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

async function worker() {
  vi.resetModules();
  const handlers = new Map();
  const scope = "https://caixa.example.org/";
  const self = {
    location: new URL(scope),
    addEventListener: (name, handler) => handlers.set(name, handler),
    skipWaiting: vi.fn(async () => {}),
    registration: { scope, showNotification: vi.fn(async () => {}) },
    clients: {
      claim: vi.fn(async () => {}),
      matchAll: vi.fn(async () => []),
      openWindow: vi.fn(async () => ({})),
    },
  };
  const caches = {
    keys: vi.fn(async () => ["antigo", "outro"]),
    delete: vi.fn(async () => true),
  };
  vi.stubGlobal("self", self);
  vi.stubGlobal("caches", caches);
  await import("../frontend/standalone/push/sw.js");
  const notification = {
    close: vi.fn(),
    data: { url: "https://outro.example" },
  };
  function dispatch(name, data) {
    const waitUntil = vi.fn();
    handlers.get(name)({ data, notification, waitUntil });
    expect(waitUntil).toHaveBeenCalledOnce();
    return waitUntil.mock.calls[0][0];
  }
  return { ...self, caches, dispatch, notification, scope };
}

it("aguarda a instalação e limpa os caches antes de assumir as janelas", async () => {
  const app = await worker();
  await app.dispatch("install");
  expect(app.skipWaiting).toHaveBeenCalledOnce();
  await app.dispatch("activate");
  expect(app.caches.delete.mock.calls.flat()).toEqual([
    "notifications-push-settings-v1",
    "antigo",
    "outro",
  ]);
  expect(app.caches.delete).toHaveBeenCalledBefore(app.clients.claim);
  expect(app.clients.claim).toHaveBeenCalledOnce();
});

it.each(["InvalidStateError", "AbortError"])(
  "propaga erro de instalação %s sem assumir janelas",
  async (reason) => {
    const app = await worker();
    app.skipWaiting.mockRejectedValue(new DOMException("", reason));
    await expect(app.dispatch("install")).rejects.toMatchObject({
      name: reason,
    });
    expect(app.clients.claim).not.toHaveBeenCalled();
  },
);

it.each(["keys", "delete"])(
  "não assume janelas após falha de caches.%s",
  async (operation) => {
    const app = await worker();
    app.caches[operation].mockRejectedValue(Error("cache"));
    await expect(app.dispatch("activate")).rejects.toThrow("cache");
    expect(app.clients.claim).not.toHaveBeenCalled();
  },
);

it.each([
  undefined,
  {
    json: () => {
      throw Error("inválido");
    },
  },
  { body: "privado", url: "https://outro.example" },
])(
  "exibe somente aviso genérico independentemente do payload %#",
  async (data) => {
    const app = await worker();
    await app.dispatch("push", data);
    expect(app.registration.showNotification).toHaveBeenCalledExactlyOnceWith(
      "Notifications Admin",
      {
        body: "🔔 Nova atividade. Abra o leitor protegido para conferir.",
        tag: "activity",
        icon: "/icon-192.png",
      },
    );
  },
);

it.each(["NotAllowedError", "AbortError"])(
  "propaga falha %s ao exibir o aviso sem abrir janelas",
  async (name) => {
    const app = await worker();
    app.registration.showNotification.mockRejectedValue(
      new DOMException("", name),
    );
    await expect(app.dispatch("push")).rejects.toMatchObject({ name });
    expect(app.clients.openWindow).not.toHaveBeenCalled();
  },
);

it("fecha o aviso e foca apenas a janela da raiz", async () => {
  const app = await worker();
  const focus = vi.fn(async () => ({}));
  app.clients.matchAll.mockResolvedValue([
    { url: app.scope + "outra" },
    { url: app.scope, focus },
  ]);
  await app.dispatch("notificationclick");
  expect(app.notification.close).toHaveBeenCalledBefore(app.clients.matchAll);
  expect(app.clients.matchAll).toHaveBeenCalledWith({ type: "window" });
  expect(focus).toHaveBeenCalledOnce();
  expect(app.clients.openWindow).not.toHaveBeenCalled();
});

it.each([[[]], [[{ url: "https://outro.example" }]]])(
  "abre somente a raiz quando não há leitor %#",
  async (clients) => {
    const app = await worker();
    app.clients.matchAll.mockResolvedValue(clients);
    await app.dispatch("notificationclick");
    expect(app.clients.openWindow).toHaveBeenCalledExactlyOnceWith("/");
  },
);

it.each(["matchAll", "focus", "openWindow"])(
  "preserva a falha de %s sem navegar para dados externos",
  async (operation) => {
    const app = await worker();
    const failure = vi.fn().mockRejectedValue(Error(operation));
    if (operation === "focus")
      app.clients.matchAll.mockResolvedValue([
        { url: app.scope, focus: failure },
      ]);
    else app.clients[operation] = failure;
    await expect(app.dispatch("notificationclick")).rejects.toThrow(operation);
    expect(app.notification.close).toHaveBeenCalledOnce();
    expect(app.clients.openWindow).not.toHaveBeenCalledWith(
      app.notification.data.url,
    );
  },
);
