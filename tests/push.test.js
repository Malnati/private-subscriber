import { expect, it, vi } from "vitest";
import { browser, device, reject, settle, subscription } from "./browser.js";

const enabled = { linked: true, permission: "granted" };
const info = (app) => app.get("push-info").textContent;

it("pede permissão e registra apenas os campos da assinatura após autenticação", async () => {
  const app = await browser({ linked: true, permission: "default" });
  expect(app.Notification.requestPermission).toHaveBeenCalledOnce();
  expect(app.push.subscribe).toHaveBeenCalledWith({
    userVisibleOnly: true,
    applicationServerKey: new Uint8Array([3]),
  });
  expect(app.requests("subscribe")[0].body).toEqual({
    device: device.id,
    subscription: {
      endpoint: "https://push.example.org",
      auth: "a",
      p256dh: "p",
    },
  });
  expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
  expect(info(app)).toMatch(/Avisos ativados/);
  await app.tick(10000);
  expect(app.requests("config")).toHaveLength(1);
});

it.each(["denied", "default"])(
  "não cria assinatura com permissão %s nem repete pedido em clique sintético",
  async (answer) => {
    const app = await browser({ linked: true, permission: "default", answer });
    app.event(app.document, "click");
    await app.tick(5000);
    expect(app.Notification.requestPermission).toHaveBeenCalledOnce();
    expect(app.requests("config")).toHaveLength(0);
    expect(info(app)).toMatch(/permita notificações/);
  },
);

it("mantém leitura disponível sem suporte a notificações", async () => {
  const app = await browser({
    ...enabled,
    window: { Notification: undefined },
  });
  expect(info(app)).toMatch(/ler pela caixa/);
  expect(app.row()).not.toBeNull();
  expect(app.push.subscribe).not.toHaveBeenCalled();
});

it("reaproveita assinatura da mesma chave", async () => {
  const existing = subscription();
  const app = await browser({ ...enabled, existing });
  expect(app.push.subscribe).not.toHaveBeenCalled();
  expect(existing.unsubscribe).not.toHaveBeenCalled();
  expect(app.requests("subscribe")).toHaveLength(1);
  expect(info(app)).toMatch(/Avisos ativados/);
});

it("substitui a assinatura após mudança de chave", async () => {
  const existing = subscription(9);
  const app = await browser({ ...enabled, existing });
  expect(existing.unsubscribe).toHaveBeenCalledBefore(app.push.subscribe);
  expect(app.push.subscribe).toHaveBeenCalledOnce();
  expect(info(app)).toMatch(/Avisos ativados/);
});

it.each([async () => false, reject])(
  "interrompe a troca se não puder cancelar a assinatura antiga %#",
  async (unsubscribe) => {
    const existing = { ...subscription(9), unsubscribe };
    const app = await browser({ ...enabled, existing });
    expect(app.push.subscribe).not.toHaveBeenCalled();
    expect(app.requests("subscribe")).toHaveLength(0);
    expect(info(app)).toMatch(/Confira as permissões/);
  },
);

it.each([
  ["configuração indisponível", { routes: { config: () => null } }],
  ["chave ausente", { routes: { config: () => ({ key: null }) } }],
  ["consulta recusada", { push: { getSubscription: vi.fn(reject) } }],
  ["cadastro recusado", { push: { subscribe: vi.fn(reject) } }],
])("mantém a caixa disponível com %s", async (_, options) => {
  const app = await browser({ ...enabled, ...options });
  expect(app.requests("subscribe")).toHaveLength(0);
  expect(info(app)).toMatch(/Confira as permissões/);
  expect(app.row().disabled).toBe(false);
});

it.each([
  ["nova", false, reject],
  ["nova", false, () => ({ ok: false })],
  ["existente", true, reject],
  ["existente", true, () => ({ ok: false })],
])(
  "desfaz somente a inscrição nova após falha de verificação (%s, %#)",
  async (_, reuse, verify) => {
    const current = subscription();
    const app = await browser({
      ...enabled,
      existing: reuse ? current : null,
      push: { subscribe: vi.fn().mockResolvedValue(current) },
      routes: { verify },
    });
    expect(current.unsubscribe).toHaveBeenCalledTimes(reuse ? 0 : 1);
    expect(info(app)).toMatch(/Confira as permissões/);
  },
);

it("evita autenticação concorrente e cancela a inscrição se a página sair durante a criação", async () => {
  const result = Promise.withResolvers();
  const current = subscription();
  const app = await browser({
    ...enabled,
    push: { subscribe: vi.fn(() => result.promise) },
  });
  await app.row().onclick();
  expect(app.feedback()).toMatch(/Aguarde a confirmação/);
  app.visibility(true);
  result.resolve(current);
  await settle();
  expect(current.unsubscribe).toHaveBeenCalledOnce();
  expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
});

// Estes controles são opcionais no bundle e não estão no HTML atual.
const manual = { linked: true, buttons: ["subscribe", "unsubscribe"] };

it("ativa e desativa pelo controle opcional, fechando avisos antigos", async () => {
  const existing = subscription();
  const app = await browser({ ...manual, existing });
  await app.click("subscribe");
  expect(app.feedback()).toMatch(/Renove/);
  await app.click("unsubscribe");
  expect(app.requests("unsubscribe")[0].body).toEqual({ device: device.id });
  expect(existing.unsubscribe).toHaveBeenCalledOnce();
  expect(app.close).toHaveBeenCalledOnce();
  expect(app.feedback()).toMatch(/Avisos desativados/);
});

it.each([{ worker: false }, { answer: "denied" }])(
  "orienta sobre ativação manual indisponível %#",
  async (options) => {
    const app = await browser({ ...manual, ...options });
    await app.click("subscribe");
    expect(app.feedback()).toMatch(/Verifique a aprovação/);
    expect(app.requests("subscribe")).toHaveLength(0);
  },
);

it.each([reject, () => ({ ok: false })])(
  "preserva inscrição local se o cancelamento remoto falhar %#",
  async (verify) => {
    const existing = subscription();
    const app = await browser({ ...manual, existing, routes: { verify } });
    await app.click("unsubscribe");
    expect(existing.unsubscribe).not.toHaveBeenCalled();
    expect(app.feedback()).toMatch(/revogue o aparelho/);
  },
);

it("repete a solicitação em gesto confiável após o primeiro diálogo ser ignorado", async () => {
  const app = await browser({
    linked: true,
    permission: "default",
    answer: "default",
  });
  // O JSDOM não cria eventos isTrusted. Exercitamos o listener registrado.
  const [, retry] = app.listeners.mock.calls.find(([name]) => name === "click");
  app.Notification.requestPermission.mockImplementationOnce(
    async () => (app.Notification.permission = "granted"),
  );
  retry({ isTrusted: true });
  await settle();
  expect(app.Notification.requestPermission).toHaveBeenCalledTimes(2);
  expect(app.requests("subscribe")).toHaveLength(1);
  expect(info(app)).toMatch(/Avisos ativados/);
});

it.each(["aba oculta", "aprovação retirada"])(
  "abandona a permissão tardia com %s",
  async (reason) => {
    const result = Promise.withResolvers();
    const app = await browser({
      linked: true,
      permission: "default",
      requestPermission: () => result.promise,
    });
    if (reason === "aba oculta") app.visibility(true);
    else {
      app.routes.status = () => ({ missing: true });
      await app.tick(5000);
    }
    app.Notification.permission = "granted";
    result.resolve("granted");
    await settle();
    expect(app.requests("config")).toHaveLength(0);
    expect(app.push.subscribe).not.toHaveBeenCalled();
  },
);
