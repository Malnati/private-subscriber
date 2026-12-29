import { expect, it } from "vitest";
import {
  browser,
  code,
  device,
  envelope,
  item,
  server,
  header,
  settle,
  subscription,
  delivery,
  reject,
} from "./browser.js";

const second = "https://segundo.example.org";
const third = "https://terceiro.example.org";
const extra = { id: "02".repeat(16), key: { type: "private-2" } };
const config = { server, providers: [server, second, third] };
const stored = {
  server,
  device,
  ["server:" + second]: second,
  ["device:" + second]: extra,
};
const state = (data = {}) => ({
  envelope: envelope({
    approved: true,
    topics: ["deploy", "vazio"],
    items: [item],
    ...data,
  }),
});
const multi = async (options = {}) => {
  const app = await browser({
    ...config,
    stored,
    routes: { status: () => state() },
    ...options,
  });
  return app;
};
const addresses = (app) =>
  [...app.get("provider-list").children].map((el) => el.textContent);
const group = (app, address) =>
  [...app.get("deliveries").children].find(
    (el) => el.dataset.provider === address,
  );
const select = async (app, address) => {
  await app.click("providers-tab");
  const tab = [...app.get("provider-list").querySelectorAll("button")].find(
    (el) => el.textContent === address,
  );
  tab.click();
  await settle();
};
const scan = async (app, data) => {
  app.decode.mockReturnValue({ data });
  await app.click("scan");
  await app.tick(200);
};
const routed = (app, name) =>
  app.requests(name).map((call) => call.init.headers[header]);

it.each([
  second,
  second + "/",
  "https://caixa.example.org/?provider=" + second + "/",
])(
  "cadastra outro Provider com QR %s e preserva a chave original",
  async (qr) => {
    const app = await browser({ ...config, linked: true });
    await scan(app, qr);
    expect(addresses(app)).toEqual([server, second]);
    expect(app.indexedDB.data.get("server:" + second)).toBe(second);
    expect(app.indexedDB.data.get("device")).toBe(device);
    expect(app.get("pairing").hidden).toBe(false);
    expect(app.feedback()).toContain(second);
    await scan(app, third);
    expect(addresses(app)).toEqual([server, second, third]);
    await scan(app, second);
    expect(addresses(app)).toEqual([server, second, third]);
    expect(app.indexedDB.store.put).toHaveBeenCalledTimes(2);
    expect(app.requests("pair")).toHaveLength(0);
  },
);

it.each([
  "https://fora.example.org",
  second + "?next=x",
  second + ".evil",
  "https://fora.example.org/?provider=" + second + "/",
  "http://segundo.example.org",
  "https://a@segundo.example.org",
])("rejeita QR fora do catálogo %s", async (qr) => {
  const app = await multi();
  await scan(app, qr);
  expect(app.get("scan-status").textContent).toMatch(/inválido/);
  expect(addresses(app)).toEqual([server, second]);
  expect(app.indexedDB.store.put).not.toHaveBeenCalled();
});

it.each([second, third])(
  "reverte o cadastro abortado de %s sem alterar o vínculo",
  async (address) => {
    const app = await browser({ ...config, linked: true, dbFailure: "write" });
    await scan(app, address);
    expect(addresses(app)).toEqual([server]);
    expect(app.feedback()).toMatch(/armazenamento/);
    expect(app.get("scan").disabled).toBe(false);
    expect(app.indexedDB.data.get("device")).toBe(device);
  },
);

it("pareia somente com o Provider escolhido e guarda uma chave separada", async () => {
  const app = await browser({ ...config, stored: { server, device: extra } });
  await scan(app, second);
  await scan(app, code);
  await app.click("pair");
  expect(routed(app, "connect")).toEqual([second]);
  expect(app.requests("connect")[0].body).toEqual({ code, spki: "Ag==" });
  expect(app.navigator.credentials.create).not.toHaveBeenCalled();
  expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
  expect(app.requests("pair")).toHaveLength(0);
  expect(app.indexedDB.data.get("device")).toBe(extra);
  expect(app.indexedDB.data.get("device:" + second)).toEqual({
    ...device,
    via: server,
  });
  expect(app.window.sessionStorage.length).toBe(0);
  expect(app.location.reload).not.toHaveBeenCalled();
  expect(routed(app, "status")).toContain(second);
});

it.each(["convite", "resposta"])(
  "mantém o vínculo inicial se falhar %s no segundo cadastro",
  async (action) => {
    const app = await browser({
      ...config,
      linked: true,
      routes: {
        connect:
          action === "convite"
            ? reject
            : () => ({ envelope: envelope({ device: "invalid" }) }),
      },
    });
    await scan(app, second);
    await scan(app, code);
    await app.click("pair");
    expect(routed(app, "connect")).toEqual([second]);
    expect(app.navigator.credentials.create).not.toHaveBeenCalled();
    expect(app.indexedDB.data.get("device")).toBe(device);
    expect(app.indexedDB.data.has("device:" + second)).toBe(false);
    expect(app.location.reload).not.toHaveBeenCalled();
  },
);

it("restaura dois vínculos e agrupa tópicos de nomes iguais por endereço, mesmo sem entregas", async () => {
  const app = await multi();
  expect(addresses(app)).toEqual([server, second]);
  expect(app.get("message-count").textContent).toBe("2 mensagens");
  for (const [address, key] of [
    [server, device],
    [second, extra],
  ]) {
    const card = group(app, address);
    expect(card.textContent).toContain(address);
    expect(
      [...card.querySelectorAll("h3")].map((el) => el.textContent),
    ).toEqual(["deploy1", "vazio0"]);
    expect(card.querySelector("button").getAttribute("aria-label")).toContain(
      address,
    );
    expect(
      app
        .requests("status")
        .find((call) => call.init.headers[header] === address).body.device,
    ).toBe(key.id);
  }
  await select(app, second);
  expect(app.get("device").textContent.replaceAll(" ", "")).toBe(extra.id);
  await app.tick(5000);
  expect(routed(app, "status")).toEqual([server, second, server, second]);
});

it.each([server, second])(
  "abre, confirma recibo e exclui somente na origem %s com mesmo ID de mensagem",
  async (address) => {
    const app = await multi({
      routes: {
        status: () => state(),
        verify: () =>
          delivery({
            test: true,
            envelope: envelope({ message: "teste", receipt: "r" }),
          }),
      },
    });
    const other = address === server ? second : server;
    await select(app, other);
    await app.click("topics-tab");
    await group(app, address).querySelector("button").onclick();
    expect(app.get("message").textContent).toBe("teste");
    expect(app.get("inbox").textContent).toContain(address);
    await app.click("clear");
    for (const action of ["read", "verify", "ack", "delete"])
      expect(routed(app, action)).toEqual([address]);
    expect(app.requests("delete")[0].body.device).toBe(
      address === server ? device.id : extra.id,
    );
  },
);

it.each(["read", "verify", "delete"])(
  "não repete %s em outro servidor após erro",
  async (action) => {
    const app = await multi({
      routes: { status: () => state(), [action]: reject },
    });
    await group(app, second).querySelector("button").onclick();
    if (action === "delete") await app.click("clear");
    expect(routed(app, action)).toEqual([second]);
    expect(app.get("message").textContent).toBe("");
    expect(group(app, server).querySelector("button").disabled).toBe(false);
  },
);

it.each([
  () => ({ missing: true }),
  () => state({ approved: false }),
  reject,
  () => state({ topics: "bad" }),
])(
  "isola falha ou revogação e retoma somente o servidor afetado %#",
  async (fail) => {
    const app = await multi();
    app.routes.status = (_, address) => (address === second ? fail() : state());
    await app.tick(5000);
    expect(group(app, second).querySelector("button")).toBeNull();
    expect(group(app, second).textContent).toMatch(
      /vínculo|aprovação|conexão/i,
    );
    expect(group(app, server).querySelector("button")).toBeTruthy();
    app.routes.status = () => state();
    await app.tick(5000);
    expect(group(app, second).querySelector("button")).toBeTruthy();
  },
);

it.each([server, second])(
  "um servidor lento não bloqueia o outro e a resposta antiga é descartada %s",
  async (slow) => {
    const pending = Promise.withResolvers();
    const app = await multi({
      routes: {
        status: (_, address) => (address === slow ? pending.promise : state()),
      },
    });
    await app.tick(5000);
    expect(routed(app, "status").filter((a) => a !== slow)).toHaveLength(2);
    app.visibility(true);
    pending.resolve(state());
    await settle();
    expect(group(app, slow).querySelector("button")).toBeNull();
    app.visibility(false);
    await settle();
    expect(group(app, slow).querySelector("button")).toBeTruthy();
  },
);

it.each([server, second])(
  "remove só o servidor selecionado %s e ignora retorno tardio",
  async (address) => {
    const existing = subscription();
    const app = await multi({ existing });
    const other = address === server ? second : server;
    const pending = Promise.withResolvers();
    app.routes.status = (_, target) =>
      target === address ? pending.promise : state();
    await app.tick(5000);
    await select(app, address);
    await app.click("forget");
    pending.resolve(state());
    await settle();
    expect(addresses(app)).toEqual([other]);
    expect(group(app, address)).toBeUndefined();
    expect(group(app, other).querySelector("button")).toBeTruthy();
    expect(
      app.indexedDB.data.get(
        address === server ? "device:" + second : "device",
      ),
    ).toBe(address === server ? extra : device);
    expect(existing.unsubscribe).toHaveBeenCalledTimes(
      address === server ? 1 : 0,
    );
  },
);

it.each([{ dbFailure: "write" }, { window: { confirm: () => false } }])(
  "cancelamento ou falha de remoção preserva os dois vínculos %#",
  async (options) => {
    const app = await multi(options);
    await select(app, second);
    await app.click("forget");
    expect(addresses(app)).toEqual([server, second]);
    expect(app.indexedDB.data.get("device:" + second)).toBe(extra);
  },
);

it("não consulta um Provider retirado do catálogo", async () => {
  const app = await multi({ providers: [server, third] });
  expect(routed(app, "status")).toEqual([server]);
  expect(app.indexedDB.data.get("device:" + second)).toBe(extra);
  expect(addresses(app)).toEqual([server]);
});

it.each([server, second])(
  "só orienta a aprovação após confirmar a persistência da chave em %s",
  async (target) => {
    const pending = Promise.withResolvers();
    const app = await multi({
      routes: {
        status: (_, address) =>
          address === target
            ? state({ approved: false, proof: "pending" })
            : state(),
        confirm: () => pending.promise,
      },
    });
    await select(app, target);
    expect(routed(app, "confirm")).toEqual([target]);
    expect(app.get("device").textContent).toBe("");
    expect(app.get("approval-hint").hidden).toBe(true);
    pending.resolve({});
    await settle();
    expect(app.get("device").textContent.replaceAll(" ", "")).toBe(
      target === server ? device.id : extra.id,
    );
    expect(app.get("approval-hint").hidden).toBe(false);
  },
);

it.each([reject, () => null])(
  "não orienta a aprovação se a confirmação falhar %#",
  async (confirm) => {
    const app = await multi({
      routes: {
        status: (_, address) =>
          address === second
            ? state({ approved: false, proof: "pending" })
            : state(),
        confirm,
      },
    });
    await select(app, second);
    expect(app.get("device").textContent).toBe("");
    expect(app.get("approval-hint").hidden).toBe(true);
    expect(app.feedback()).toMatch(/conexão/);
    expect(group(app, server).querySelector("button")).toBeTruthy();
  },
);

it.each([server, second])(
  "preserva o conteúdo aberto quando somente o outro Provider falha %s",
  async (target) => {
    const app = await multi();
    await group(app, target).querySelector("button").onclick();
    app.routes.status = (_, address) =>
      address === target ? state() : reject();
    await app.tick(5000);
    expect(app.get("message").textContent).toBe("privada");
    app.routes.status = () => ({ missing: true });
    await app.tick(5000);
    expect(app.get("message").textContent).toBe("");
    expect(app.get("message-provider").textContent).toBe("");
  },
);

it.each([second, third])(
  "descarta o convite ao selecionar outro cadastro sem vínculo %s",
  async (target) => {
    const app = await browser(config);
    await scan(app, second);
    await scan(app, third);
    await select(app, target);
    await scan(app, code);
    expect(app.get("code").value).toBe(code);
    await select(app, target === second ? third : second);
    expect(app.get("code").value).toBe("");
    await app.click("pair");
    expect(app.requests("pair")).toHaveLength(0);
  },
);

it.each([server, second])(
  "abre Topics quando outro servidor ainda aguarda convite %s",
  async (target) => {
    const values = { ...stored };
    delete values[target === server ? "device" : "device:" + second];
    const app = await multi({ stored: values });
    expect(app.get("topics").hidden).toBe(false);
    expect(group(app, target).textContent).toMatch(/vincule/);
    expect(routed(app, "status")).toEqual([
      target === server ? second : server,
    ]);
  },
);

it.each([
  "http://inseguro.example",
  "https://user@fora.example",
  "https://host.example/path",
])("ignora endereços inválidos até no catálogo %s", async (bad) => {
  const app = await multi({ providers: [server, second, bad] });
  await scan(app, bad);
  expect(app.get("scan-status").textContent).toMatch(/inválido/);
  expect(addresses(app)).toEqual([server, second]);
});

it("mantém a assinatura de avisos no servidor padrão sem enviá-la aos demais", async () => {
  const app = await multi({ permission: "granted" });
  expect(routed(app, "config")).toEqual([server]);
  expect(routed(app, "subscribe")).toEqual([server]);
  expect(routed(app, "verify")).toEqual([server]);
});

it.each(["read", "delete"])(
  "a ação %s em outro servidor não fecha os avisos do servidor padrão",
  async (action) => {
    const app = await multi();
    await group(app, second).querySelector("button").onclick();
    if (action === "delete") await app.click("clear");
    expect(app.close).not.toHaveBeenCalled();
  },
);

it.each([server, second])(
  "uma troca de Provider não envia a confirmação de leitura pendente em %s",
  async (address) => {
    const app = await multi();
    const pending = Promise.withResolvers();
    app.routes.read = () => pending.promise;
    const reading = group(app, address).querySelector("button").onclick();
    await settle();
    await select(app, address === second ? server : second);
    pending.resolve({ id: "operation", sessionBound: true });
    await reading;
    expect(app.requests("verify")).toHaveLength(0);
    expect(app.get("message").textContent).toBe("");
  },
);

it("uma só autenticação abre três caixas sem repassar a asserção e usa sessões próprias", async () => {
  const app = await multi({
    stored: {
      ...stored,
      ["server:" + third]: third,
      ["device:" + third]: { ...extra, id: "03".repeat(16) },
    },
  });
  expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
  expect(app.requests("session")).toHaveLength(1);
  expect(routed(app, "connect")).toEqual([second, third]);
  expect(app.requests("connect")[0].body).toEqual({ device: extra.id });
  expect(app.requests("connect")[0].init.headers).toMatchObject({
    "X-Private-Source": server,
    "X-Private-Device": device.id,
    "X-Private-Session": "s".repeat(43),
  });
  expect(routed(app, "status").sort()).toEqual([server, second, third].sort());
  expect(
    app.requests("status").find((c) => c.init.headers[header] === second).init
      .headers["X-Private-Session"],
  ).toBe("z".repeat(43));
  expect(app.document.querySelector("[data-unlock]")).toBeNull();
  await app.click("lock");
  expect(routed(app, "logout").sort()).toEqual([server, second, third].sort());
});
it.each(["lock", "expiry"])(
  "não reabre caixa após retorno tardio em %s",
  async (reason) => {
    const pending = Promise.withResolvers();
    const app = await multi({
      routes: {
        connect: () => pending.promise,
        session: () => ({ session: "s".repeat(43), expiresIn: 5 }),
      },
    });
    expect(app.requests("connect")).toHaveLength(1);
    if (reason === "lock") await app.click("lock");
    else await app.tick(5000);
    pending.resolve({
      envelope: envelope({
        device: extra.id,
        session: "z".repeat(43),
        expiresIn: 900,
      }),
    });
    await settle();
    expect(routed(app, "status")).not.toContain(second);
    expect(app.get("workspace").hidden).toBe(true);
  },
);
it.each(["wrong", "invalid", "offline"])(
  "reconecta sem nova biometria após falha %s",
  async (reason) => {
    let fail = true;
    const app = await multi({
      routes: {
        connect: () => {
          if (fail && reason === "offline") reject();
          return {
            envelope: envelope({
              device: fail && reason === "wrong" ? device.id : extra.id,
              session: fail && reason === "invalid" ? "bad" : "z".repeat(43),
              expiresIn: 900,
            }),
          };
        },
      },
    });
    expect(routed(app, "status")).toEqual([server]);
    fail = false;
    app.document.querySelector("[data-unlock]").click();
    await settle();
    expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
    expect(routed(app, "status")).toEqual([server, second]);
  },
);

it.each(["fingerprint", "session"])(
  "recusa cadastro com %s incorreto antes de gravar a chave",
  async (failure) => {
    const app = await browser({
      ...config,
      linked: true,
      stored: { server },
      routes: {
        connect: () => ({
          envelope: envelope({
            device: failure === "fingerprint" ? extra.id : device.id,
            session: failure === "session" ? "bad" : "z".repeat(43),
            expiresIn: 900,
          }),
        }),
      },
    });
    await scan(app, second);
    await scan(app, code);
    await app.click("pair");
    expect(app.indexedDB.data.has("device:" + second)).toBe(false);
    expect(app.navigator.credentials.create).not.toHaveBeenCalled();
    expect(routed(app, "status")).toEqual([server]);
  },
);
it.each([409, 410])(
  "explica como vincular uma caixa antiga ou revogada e preserva a chave após HTTP %s",
  async (httpError) => {
    const app = await multi({ routes: { connect: () => ({ httpError }) } });
    await select(app, second);
    expect(app.feedback()).toMatch(/convite/);
    expect(app.get("identity").hidden).toBe(false);
    expect(app.indexedDB.data.get("device:" + second)).toBe(extra);
    expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
    expect(routed(app, "status")).toEqual([server]);
  },
);
it("limita todas as caixas ao prazo da autenticação inicial", async () => {
  const app = await multi({
    routes: { session: () => ({ session: "s".repeat(43), expiresIn: 4 }) },
  });
  expect(routed(app, "status")).toEqual([server, second]);
  await app.tick(4000);
  expect(app.get("workspace").hidden).toBe(true);
  expect(routed(app, "logout")).toEqual([server, second]);
});

it.each([second, third])(
  "dá preferência ao vínculo já aprovado em %s se o padrão foi adicionado depois",
  async (via) => {
    const app = await multi({
      stored: {
        server,
        device: { ...device, via },
        ["server:" + via]: via,
        ["device:" + via]: extra,
      },
    });
    expect(routed(app, "unlock")).toEqual([via]);
    expect(routed(app, "connect")).toEqual([server]);
    expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
  },
);
it.each([third, "https://fora.example"])(
  "ignora uma preferência sem vínculo em %s",
  async (via) => {
    const app = await multi({ stored: { server, device: { ...device, via } } });
    expect(routed(app, "unlock")).toEqual([server]);
    expect(app.requests("connect")).toHaveLength(0);
  },
);
it.each([409, 410])(
  "bloqueia ao remover o último vínculo ativo se restar uma caixa com erro %s",
  async (httpError) => {
    const app = await multi({ routes: { connect: () => ({ httpError }) } });
    await select(app, server);
    await app.click("forget");
    expect(app.get("workspace").hidden).toBe(true);
    expect(app.get("access-retry").hidden).toBe(false);
    expect(app.indexedDB.data.get("device:" + second)).toBe(extra);
  },
);
