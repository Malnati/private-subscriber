import { expect, it, vi } from "vitest";
import {
  browser,
  code,
  device,
  envelope,
  reject,
  server,
  settle,
  subscription,
} from "./browser.js";

it("vincula por código, valida o desafio e persiste a chave privada antes de liberar o acesso", async () => {
  const app = await browser({ server, stored: { server } });
  expect(app.feedback()).toContain(server);
  app.get("code").value = " " + code + " ";
  await app.click("pair");
  expect(app.get("code").value).toBe("");
  expect(app.subtle.generateKey).toHaveBeenCalledWith(
    expect.objectContaining({ name: "RSA-OAEP" }),
    false,
    ["encrypt", "decrypt"],
  );
  expect(app.requests("enroll")[0].body).toEqual({ code, spki: "Ag==" });
  const { publicKey } = app.navigator.credentials.create.mock.calls[0][0];
  expect([...publicKey.user.id]).toEqual([251, 255]);
  expect([...new Uint8Array(publicKey.challenge)]).toEqual([5, 6]);
  expect(app.requests("app-finish")[0].body).toEqual({
    id: "desafio",
    response: {
      id: "cred",
      type: "public-key",
      rawId: "-_8",
      response: { clientDataJSON: "AQ", signature: "_w" },
    },
  });
  expect(app.indexedDB.data.get("device")).toEqual(device);
  expect(app.window.sessionStorage.length).toBe(0);
  expect(app.indexedDB.store.add).toHaveBeenCalledTimes(2);
  expect(app.navigator.credentials.create).toHaveBeenCalledOnce();
  expect(app.location.reload).not.toHaveBeenCalled();
  expect(app.navigator.credentials.get).not.toHaveBeenCalled();
  expect(app.requests("status")).toHaveLength(1);
});

it.each(["", code.slice(1), code + "a", "!".repeat(32)])(
  "descarta convite inválido sem enviá-lo %#",
  async (value) => {
    const app = await browser();
    app.get("code").value = value;
    await app.click("pair");
    expect(app.get("code").value).toBe("");
    expect(app.requests("enroll")).toHaveLength(0);
    expect(app.subtle.generateKey).toHaveBeenCalledOnce();
    expect(app.feedback()).toMatch(/Solicite outro código/);
  },
);

it.each([
  [
    "sessão inválida",
    (app) =>
      (app.routes.enroll = () => ({
        envelope: envelope({ device: device.id, session: "x", expiresIn: 900 }),
      })),
  ],
  ["resposta ausente", (app) => (app.routes.enroll = () => ({}))],
  [
    "chave indisponível",
    (app) => app.subtle.generateKey.mockRejectedValue(Error()),
  ],
  ["HTTP", (app) => (app.routes.enroll = () => null)],
  [
    "identificador incorreto",
    (app) =>
      (app.routes.enroll = () => ({
        envelope: envelope({
          device: "outra",
          session: "s".repeat(43),
          expiresIn: 900,
        }),
      })),
  ],
  ["escrita abortada", () => {}],
])("não persiste um vínculo após %s", async (reason, setup) => {
  const app = await browser({
    dbFailure: reason === "escrita abortada" ? "provider-write" : undefined,
  });
  setup(app);
  app.get("code").value = code;
  await app.click("pair");
  expect(app.indexedDB.data.has("device")).toBe(false);
  expect(app.location.reload).not.toHaveBeenCalled();
  expect(app.get("pair").disabled).toBe(false);
  expect(app.feedback()).toMatch(/Solicite outro código/);
  expect(app.navigator.credentials.create).toHaveBeenCalledOnce();
});

it("renova o prazo de 60 s a cada entrada manual", async () => {
  const app = await browser();
  const input = app.get("code");
  input.value = "a";
  app.event(input, "input");
  await app.tick(30000);
  input.value = code;
  app.event(input, "input");
  await app.tick(59999);
  expect(input.value).toBe(code);
  await app.tick(1);
  expect(input.value).toBe("");
});

const pending = () => ({
  envelope: envelope({ approved: false, proof: "prova" }),
});

it("confirma a prova, agrupa o identificador e aguarda aprovação antes de mostrar a caixa", async () => {
  const app = await browser({ linked: true, routes: { status: pending } });
  expect(app.requests("confirm")[0].body).toEqual({
    device: device.id,
    proof: "prova",
  });
  expect(app.get("device").textContent).toBe(Array(8).fill("0101").join(" "));
  expect(app.get("reader").hidden).toBe(true);
  expect(app.feedback()).toMatch(/aprove no terminal/);
  app.routes.status = () => ({ envelope: envelope({ approved: true }) });
  await app.tick(5000);
  expect(app.get("reader").hidden).toBe(false);
  expect(app.get("message-count").textContent).toMatch(/Nenhuma/);
});

it.each([
  ["confirmação recusada", { status: pending, confirm: () => null }],
  ["conteúdo inválido", { status: () => ({ envelope: envelope("inválido") }) }],
  [
    "aprovação inválida",
    { status: () => ({ envelope: envelope({ approved: "false" }) }) },
  ],
  ["sem conexão", { status: reject }],
])("preserva o vínculo e recupera a caixa após %s", async (_, routes) => {
  const app = await browser({ linked: true, routes });
  expect(app.feedback()).toMatch(/Confira a conexão/);
  expect(app.get("reader").hidden).toBe(true);
  expect(app.indexedDB.data.get("device")).toBe(device);
  app.routes.status = () => ({ envelope: envelope({ approved: true }) });
  await app.tick(5000);
  expect(app.feedback()).toMatch(/Toque em uma mensagem/);
});

it("descarta consultas antigas ao ocultar e retoma sem duplicar o intervalo", async () => {
  const status = Promise.withResolvers();
  const app = await browser({
    linked: true,
    routes: { status: () => status.promise },
  });
  await app.tick(10000);
  expect(app.requests("status")).toHaveLength(1);
  app.visibility(true);
  status.resolve({ missing: true });
  await app.tick(10000);
  expect(app.feedback()).toBe("");
  app.visibility(false);
  app.event(app.window, "pageshow");
  await settle();
  expect(app.requests("status")).toHaveLength(2);
  expect(app.feedback()).toMatch(/Remova a chave/);
});

it("remove vínculo, servidor e avisos locais e interrompe consultas", async () => {
  const existing = subscription();
  const app = await browser({
    linked: true,
    existing,
    server,
    stored: { server },
  });
  await app.click("forget");
  await app.tick(10000);
  expect(existing.unsubscribe).toHaveBeenCalledOnce();
  expect(app.close).toHaveBeenCalledOnce();
  expect(app.indexedDB.data.size).toBe(0);
  expect(app.requests("status")).toHaveLength(1);
  expect(app.get("workspace").hidden).toBe(true);
  expect(app.row()).toBeNull();
  expect(app.feedback()).toMatch(/Confira a revogação/);
});

it.each([
  ["cancelamento", { window: { confirm: () => false } }, /Chave mantida/],
  ["erro de armazenamento", { dbFailure: "write" }, /Revogue o identificador/],
  [
    "falha de push",
    { push: { getSubscription: vi.fn(reject) } },
    /Revogue o identificador/,
  ],
])(
  "mantém o dispositivo em caso de %s na remoção",
  async (_, options, message) => {
    const app = await browser({ linked: true, ...options });
    await app.click("forget");
    expect(app.indexedDB.data.get("device")).toBe(device);
    expect(app.get("pairing").hidden).toBe(true);
    expect(app.feedback()).toMatch(message);
  },
);
