import { expect, it, vi } from "vitest";
import {
  browser,
  delivery,
  device,
  envelope,
  item,
  now,
  reject,
  settle,
} from "./browser.js";

async function opened(overrides) {
  const app = await browser({
    linked: true,
    routes: { verify: () => delivery(overrides) },
  });
  await app.row().onclick();
  return app;
}

it("abre a entrega após confirmar a passkey", async () => {
  const app = await opened();
  expect(app.get("message").textContent).toBe("privada");
  expect(app.get("inbox").hidden).toBe(false);
});

it.each([now, now - 5, undefined, "inválido", now + 0.5])(
  "bloqueia entrega com vencimento %s",
  async (expires) => {
    const app = await opened({ expires });
    expect(app.get("message").textContent).toBe("");
    expect(app.get("inbox").hidden).toBe(true);
    expect(app.feedback()).toMatch(/Confira a aprovação/);
  },
);

it("remove conteúdo e linhas quando a aprovação é retirada", async () => {
  const app = await opened();
  app.routes.status = () => ({ envelope: envelope({ approved: false }) });
  await app.tick(5000);
  expect(app.get("reader").hidden).toBe(true);
  expect(app.get("message").textContent).toBe("");
  expect(app.row()).toBeNull();
});

it("ordena tópicos e mensagens por data, ignora tópicos desconhecidos e preserva linhas inalteradas", async () => {
  const status = {
    approved: true,
    topics: ["outro", "sem entregas", "deploy"],
    items: [
      { ...item, id: "velha", created: now - 90 },
      { ...item, id: "fora", topic: "ignorado" },
      { ...item, id: "outra", topic: "outro", created: now - 5 },
      item,
    ],
  };
  const app = await browser({
    linked: true,
    routes: { status: () => ({ envelope: envelope(status) }) },
  });
  const list = app.get("deliveries");
  expect(app.get("message-count").textContent).toBe("3 mensagens");
  expect([...list.querySelectorAll("h3")].map((h) => h.textContent)).toEqual([
    "deploy2",
    "outro1",
    "sem entregas0",
  ]);
  const row = app.row();
  expect(row.querySelector("time").dateTime).toBe(
    new Date(item.created * 1000).toISOString(),
  );
  expect(row.getAttribute("aria-label")).toMatch(
    /Abrir mensagem, deploy, .*Disponível por 2 min/,
  );
  await app.tick(5000);
  expect(app.row()).toBe(row);
  await row.onclick();
  expect(app.requests("read")[0].body).toEqual({
    device: device.id,
    id: item.id,
  });
  const key = app.navigator.credentials.get.mock.calls[0][0].publicKey;
  expect([...key.allowCredentials[0].id]).toEqual([251, 255]);
  expect(app.close).toHaveBeenCalledOnce();
});

it.each([
  [86400, false, "Disponível por 24 h"],
  [120, true, "Leitura única · 2 min"],
  [60, false, "Disponível por 60 s"],
  [61, true, "Leitura única · 61 s"],
  [undefined, true, "Leitura única"],
  [-10, false, "Permite releitura"],
  [0, true, "Leitura única"],
  [0.5, false, "Permite releitura"],
])(
  "exibe a validade da entrega ou só o modo de leitura %#",
  async (duration, once, label) => {
    const message = {
      ...item,
      expires: duration === undefined ? undefined : item.created + duration,
      once,
    };
    const app = await browser({
      linked: true,
      routes: {
        status: () => ({
          envelope: envelope({
            approved: true,
            topics: ["deploy"],
            items: [message],
          }),
        }),
      },
    });
    expect(app.get("message-count").textContent).toBe("1 mensagem");
    expect(app.row().querySelector("small").textContent).toBe(label);
  },
);

it.each([
  [
    "desafio de outro domínio",
    (app) => (app.routes.read = () => ({ options: { rpId: "outro" } })),
  ],
  [
    "autenticação cancelada",
    (app) => app.navigator.credentials.get.mockRejectedValue(Error()),
  ],
  ["rede indisponível", (app) => (app.routes.verify = reject)],
  [
    "falha ao abrir o envelope",
    (app) => app.subtle.importKey.mockRejectedValue(Error()),
  ],
  [
    "texto vazio",
    (app) => (app.routes.verify = () => delivery({ envelope: envelope("") })),
  ],
  [
    "teste ilegível",
    (app) => (app.routes.verify = () => delivery({ test: true })),
  ],
])("não revela conteúdo após %s", async (_, setup) => {
  const app = await browser({ linked: true });
  setup(app);
  await app.row().onclick();
  expect(app.get("inbox").hidden).toBe(true);
  expect(app.row().disabled).toBe(false);
  expect(app.feedback()).toMatch(/Confira a aprovação/);
  expect(app.requests("ack")).toHaveLength(0);
});

it("orienta a solicitar nova entrega se não houver envelope", async () => {
  const app = await opened({ envelope: null });
  expect(app.feedback()).toMatch(/Nenhuma entrega disponível.*Confira o envio/);
  expect(app.get("inbox").hidden).toBe(true);
  expect(app.close).toHaveBeenCalledOnce();
});

const testDelivery = {
  test: true,
  envelope: envelope({ message: "[LOG] teste", receipt: "recibo" }),
};

it("confirma a entrega de teste com recibo sem reenviar o texto", async () => {
  const app = await opened(testDelivery);
  expect(app.get("message").textContent).toBe("✅ teste");
  expect(app.requests("ack")[0].body).toEqual({
    device: device.id,
    id: item.id,
    receipt: "recibo",
  });
});

it.each([reject, () => null])(
  "informa falha de confirmação do recibo %#",
  async (ack) => {
    const app = await browser({
      linked: true,
      routes: { verify: () => delivery(testDelivery), ack },
    });
    await app.row().onclick();
    expect(app.feedback()).toMatch(/não confirmada.*Confira/);
    expect(app.row().disabled).toBe(false);
  },
);

it("copia o texto e apaga conteúdo e confirmação ao completar 30 s", async () => {
  const app = await opened();
  await app.click("copy-message");
  expect(app.navigator.clipboard.writeText).toHaveBeenCalledWith("privada");
  await app.tick(29999);
  expect(app.get("copy-result").textContent).toMatch(/Mensagem copiada/);
  await app.tick(1);
  expect(app.get("message").textContent).toBe("");
  expect(app.get("copy-result").textContent).toBe("");
  await app.click("copy-message");
  expect(app.navigator.clipboard.writeText).toHaveBeenCalledOnce();
  expect(app.requests("delete")).toHaveLength(0);
});

it("orienta a cópia manual quando o navegador recusa o acesso", async () => {
  const app = await opened();
  app.navigator.clipboard.writeText.mockRejectedValue(Error());
  await app.click("copy-message");
  expect(app.get("copy-result").textContent).toMatch(/Selecione o texto/);
});

it.each(["blur", "pagehide", "visibilitychange"])(
  "oculta o texto e ignora cópia tardia em %s",
  async (name) => {
    const app = await opened();
    const result = Promise.withResolvers();
    app.navigator.clipboard.writeText.mockReturnValue(result.promise);
    const copy = app.get("copy-message").onclick();
    if (name === "visibilitychange") app.visibility(true);
    else app.event(app.window, name);
    result.resolve();
    await copy;
    expect(app.get("message").textContent).toBe("");
    expect(app.get("inbox").hidden).toBe(true);
    expect(app.get("copy-result").textContent).toBe("");
    await app.click("clear");
    expect(app.requests("delete")).toHaveLength(0);
  },
);

it.each(["blur", "pagehide", "missing"])(
  "descarta entrega recebida após %s",
  async (name) => {
    const result = Promise.withResolvers();
    const app = await browser({
      linked: true,
      routes: { verify: () => result.promise },
    });
    const read = app.row().onclick();
    await settle();
    expect(app.requests("verify")).toHaveLength(1);
    await app.row().onclick();
    expect(app.requests("read")).toHaveLength(1);
    if (name === "missing") {
      app.routes.status = () => ({ missing: true });
      await app.tick(5000);
    } else app.event(app.window, name);
    result.resolve(delivery());
    await read;
    expect(app.get("message").textContent).toBe("");
    expect(app.get("inbox").hidden).toBe(true);
  },
);

it("apaga o texto imediatamente e confirma a exclusão só após resposta do cofre", async () => {
  const app = await opened();
  const result = Promise.withResolvers();
  app.routes.delete = () => result.promise;
  const clear = app.get("clear").onclick();
  expect(app.get("message").textContent).toBe("");
  expect(app.feedback()).not.toMatch(/excluída/);
  expect(app.requests("delete")[0].body).toEqual({
    device: device.id,
    id: item.id,
    token: "token",
  });
  result.resolve({ ok: true });
  await clear;
  expect(app.feedback()).toMatch(/Mensagem excluída/);
  expect(app.requests("status")).toHaveLength(3);
});

it("dispensa exclusão remota de entrega já consumida", async () => {
  const app = await opened({ deletion: null });
  await app.click("clear");
  expect(app.requests("delete")).toHaveLength(0);
  expect(app.feedback()).toMatch(/Mensagem excluída/);
});

it.each([
  ["token ausente", undefined, reject],
  ["token vazio", "", reject],
  ["recusa", "token", () => ({ ok: false })],
  ["confirmação malformada", "token", () => ({ ok: "false" })],
  ["rede", "token", reject],
  ["HTTP", "token", () => null],
])(
  "mantém o texto oculto e avisa quando a exclusão falha (%s)",
  async (_, deletion, remove) => {
    const app = await opened({ deletion });
    app.routes.delete = vi.fn(remove);
    await app.click("clear");
    expect(app.feedback()).toMatch(/Exclusão não confirmada.*Confira/);
    expect(app.get("message").textContent).toBe("");
    expect(app.routes.delete).toHaveBeenCalledTimes(deletion ? 1 : 0);
  },
);

it("usa o botão opcional de leitura sem escolher um identificador de entrega", async () => {
  const app = await browser({ linked: true, buttons: ["read"] });
  await app.click("read");
  expect(app.requests("read")[0].body).toEqual({ device: device.id });
  expect(app.get("message").textContent).toBe("privada");
});

it.each(["autenticação recusada", "aba oculta"])(
  "não verifica a leitura pelo botão após %s",
  async (reason) => {
    const app = await browser({ linked: true, buttons: ["read"] });
    if (reason === "aba oculta") app.visibility(true);
    else app.navigator.credentials.get.mockRejectedValue(Error());
    await app.click("read");
    expect(app.requests("verify")).toHaveLength(0);
    expect(app.get("message").textContent).toBe("");
  },
);

it.each([false, "false"])(
  "apaga conteúdo mesmo se a confirmação da nova prova falhar (%s)",
  async (approved) => {
    const app = await opened();
    app.routes.status = () => ({
      envelope: envelope({ approved, proof: "prova" }),
    });
    app.routes.confirm = reject;
    await app.tick(5000);
    expect(app.get("message").textContent).toBe("");
    expect(app.get("reader").hidden).toBe(true);
    expect(app.row()).toBeNull();
  },
);

it.each([true, false])(
  "não substitui o retorno da nova leitura pela exclusão anterior (%s)",
  async (ok) => {
    const app = await opened();
    const result = Promise.withResolvers();
    app.routes.delete = () => result.promise;
    const pending = app.get("clear").onclick();
    await app.row().onclick();
    result.resolve({ ok });
    await pending;
    expect(app.feedback()).toMatch(/Entrega aberta/);
    expect(app.get("message").textContent).toBe("privada");
  },
);
