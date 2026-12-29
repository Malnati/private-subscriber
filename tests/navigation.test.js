import { expect, it } from "vitest";
import {
  approved,
  browser,
  code,
  device,
  envelope,
  reject,
  server,
  settle,
} from "./browser.js";

function current(app, name) {
  const other = name === "providers" ? "topics" : "providers";
  expect(app.get("navigation").hidden).toBe(false);
  expect(app.get(name + "-tab").getAttribute("aria-current")).toBe("page");
  expect(app.get(other + "-tab").hasAttribute("aria-current")).toBe(false);
  expect(app.get(name).hidden).toBe(false);
  expect(app.get(other).hidden).toBe(true);
  expect(app.get("scan").hidden).toBe(false);
}

const list = (app) =>
  [...app.get("provider-list").children].map((el) => el.textContent);

it("abre Providers sem vínculo e mantém a câmera entre os destinos", async () => {
  const app = await browser({ server });
  current(app, "providers");
  const buttons = [...app.get("navigation").querySelectorAll("button")];
  expect(buttons.map((el) => el.id)).toEqual([
    "providers-tab",
    "scan",
    "topics-tab",
  ]);
  for (const button of buttons)
    expect(button.querySelector("svg")).toBeTruthy();
  expect(list(app)).toEqual([]);
  expect(app.get("provider-empty").hidden).toBe(false);
  app.get("code").value = code;
  await app.click("topics-tab");
  current(app, "topics");
  expect(app.get("code").value).toBe("");
  expect(app.get("topics-note").textContent).toMatch(/Vincule/);
  expect(app.requests("status")).toHaveLength(0);
});

it.each([
  { dbFailure: "open" },
  { server, stored: { server: "https://outro.example" } },
  { embedded: true },
])(
  "não habilita menu ou câmera se a inicialização for recusada %#",
  async (options) => {
    const app = await browser(options);
    expect(app.get("navigation").hidden).toBe(true);
    expect(app.get("scan").hidden).toBe(true);
    expect(list(app)).toEqual([]);
  },
);

it.each([
  { stored: { server } },
  { search: "?provider=" + server + "/" },
  { linked: true },
  { linked: true, stored: { server } },
])(
  "lista uma única vez o servidor cadastrado ou usado pelo vínculo %#",
  async (options) => {
    const app = await browser({ server, ...options });
    await app.click("providers-tab");
    await app.click("providers-tab");
    current(app, "providers");
    expect(list(app)).toEqual([server]);
    expect(app.get("provider-empty").hidden).toBe(true);
    await app.tick(5000);
    current(app, "providers");
    expect(list(app)).toEqual([server]);
    expect(app.requests("status")).toHaveLength(options.linked ? 2 : 0);
  },
);

it.each([
  {},
  { search: "?provider=https://outro.example/" },
  { server, search: "?provider=" + server + "/", dbFailure: "provider-write" },
])(
  "não inventa cadastro se o endereço faltar, for inválido ou não persistir %#",
  async (options) => {
    const app = await browser(options);
    current(app, "providers");
    expect(list(app)).toEqual([]);
    expect(app.get("provider-empty").hidden).toBe(false);
  },
);

it("mantém a escolha durante a atualização e mostra todos os tópicos, inclusive vazios", async () => {
  const app = await browser({ linked: true, server });
  current(app, "topics");
  await app.click("providers-tab");
  app.routes.status = () => ({
    envelope: envelope({ ...approved, topics: ["sem entregas", "deploy"] }),
  });
  await app.tick(5000);
  current(app, "providers");
  await app.click("topics-tab");
  current(app, "topics");
  expect(
    [...app.get("topics").querySelectorAll("#deliveries h3")].map(
      (el) => el.textContent,
    ),
  ).toEqual(["deploy1", "sem entregas0"]);
  expect(app.get("topics-note").hidden).toBe(true);
  expect(app.requests("read")).toHaveLength(0);
});

it.each([{ approved: true, topics: [], items: [] }, { approved: true }])(
  "orienta quando não há tópicos %#",
  async (status) => {
    const app = await browser({
      linked: true,
      routes: { status: () => ({ envelope: envelope(status) }) },
    });
    current(app, "topics");
    expect(app.get("message-count").textContent).toMatch(/Nenhum tópico/);
  },
);

it.each([
  () => ({ missing: true }),
  () => ({ envelope: envelope({ approved: false }) }),
  reject,
])(
  "não revela tópicos sem aprovação ou com erro inicial %#",
  async (status) => {
    const app = await browser({ linked: true, routes: { status } });
    await app.click("providers-tab");
    await app.click("topics-tab");
    current(app, "topics");
    expect(app.get("reader").hidden).toBe(true);
    expect(app.get("topics-note").hidden).toBe(false);
    expect(app.row()).toBeNull();
    expect(app.feedback()).toMatch(/Remova|aprove|conexão/);
  },
);

it.each([
  () => ({ missing: true }),
  () => ({ envelope: envelope({ approved: false }) }),
])(
  "limpa mensagens e tópicos ao perder acesso em Providers %#",
  async (status) => {
    const app = await browser({ linked: true, server });
    await app.row().onclick();
    await app.click("providers-tab");
    expect(app.get("message").textContent).toBe("");
    app.routes.status = status;
    await app.tick(5000);
    await app.click("topics-tab");
    expect(app.get("reader").hidden).toBe(true);
    expect(app.row()).toBeNull();
  },
);

it.each(["providers-tab", "scan"])(
  "descarta leituras em andamento ao tocar em %s",
  async (id) => {
    const response = Promise.withResolvers();
    const app = await browser({
      linked: true,
      routes: { verify: () => response.promise },
    });
    const pending = app.row().onclick();
    await settle();
    await app.click(id);
    response.resolve({ envelope: envelope("sigilo"), expires: 2000000000 });
    await pending;
    expect(app.get("message").textContent).toBe("");
    expect(app.get("inbox").hidden).toBe(true);
  },
);

async function scan(app, data) {
  app.decode.mockReturnValue({ data });
  await app.click("scan");
  await app.tick(200);
}

it.each([server, code])(
  "retorna de Topics a Providers após ler %s sem vínculo",
  async (data) => {
    const app = await browser({ server });
    await app.click("topics-tab");
    await scan(app, data);
    current(app, "providers");
    expect(list(app)).toEqual(data === server ? [server] : []);
    expect(app.get("code").value).toBe(data === code ? code : "");
    expect(app.track.stop).toHaveBeenCalledOnce();
  },
);

it.each(["providers-tab", "topics-tab"])(
  "bloqueia %s durante a captura e libera ao cancelar",
  async (id) => {
    const app = await browser({ linked: true, server });
    await app.click("scan");
    expect(app.get(id).disabled).toBe(true);
    await app.click(id);
    await app.click("cancel-scan");
    expect(app.get(id).disabled).toBe(false);
    current(app, "topics");
    expect(app.track.stop).toHaveBeenCalledOnce();
  },
);

it("reconhece o próprio servidor pela câmera sem alterar a chave", async () => {
  const app = await browser({ linked: true, server });
  await scan(app, server);
  current(app, "providers");
  expect(list(app)).toEqual([server]);
  expect(app.indexedDB.store.put).not.toHaveBeenCalled();
  expect(app.indexedDB.data.get("device")).toBe(device);
});

it.each([code, "https://outro.example", "inválido"])(
  "protege o vínculo contra QR %s",
  async (data) => {
    const app = await browser({ linked: true, server, stored: { server } });
    await scan(app, data);
    expect(app.get("code").value).toBe("");
    expect(app.indexedDB.store.put).not.toHaveBeenCalled();
    expect(app.indexedDB.data.get("device")).toBe(device);
    expect(app.requests("pair")).toHaveLength(0);
    expect(app.feedback() + app.get("scan-status").textContent).toMatch(
      /já cadastrado|inválido/,
    );
    current(app, "topics");
  },
);

it("remove o servidor da lista e exige a chave do app para voltar a Providers", async () => {
  const app = await browser({ linked: true, server, stored: { server } });
  await app.click("forget");
  expect(app.get("workspace").hidden).toBe(true);
  await app.click("access-retry");
  current(app, "providers");
  expect(list(app)).toEqual([]);
  expect(app.get("pairing").hidden).toBe(false);
});

it.each(["providers-tab", "scan"])(
  "não consome uma entrega se sair antes de confirmar a leitura por %s",
  async (id) => {
    const app = await browser({ linked: true });
    const auth = Promise.withResolvers();
    app.routes.read = () => auth.promise;
    const pending = app.row().onclick();
    await settle();
    await app.click(id);
    if (id === "providers-tab") await app.click("topics-tab");
    else await app.click("cancel-scan");
    auth.resolve({ id: "operation", sessionBound: true });
    await pending;
    expect(app.requests("verify")).toHaveLength(0);
    expect(app.get("message").textContent).toBe("");
  },
);

it.each([true, false])(
  "preserva o identificador na troca de página com aprovação %s",
  async (approved) => {
    const app = await browser({
      linked: true,
      server,
      routes: { status: () => ({ envelope: envelope({ approved }) }) },
    });
    await app.click("providers-tab");
    expect(app.get("device").textContent.replaceAll(" ", "")).toBe(device.id);
    expect(app.get("identity").hidden).toBe(false);
    expect(app.get("approval-hint").hidden).toBe(approved);
    await app.click("topics-tab");
    expect(app.get("identity").hidden).toBe(approved);
  },
);

it.each([false, true])(
  "oculta instruções da tela anterior com vínculo %s",
  async (linked) => {
    const app = await browser({ linked, server, stored: { server } });
    await app.click(linked ? "providers-tab" : "topics-tab");
    expect(app.get("feedback").hidden).toBe(true);
  },
);

it.each(["providers-tab", "scan"])(
  "não anuncia texto já ocultado ao voltar por %s",
  async (id) => {
    const app = await browser({ linked: true, server });
    await app.row().onclick();
    expect(app.feedback()).toMatch(/Entrega aberta/);
    await app.click(id);
    if (id === "scan") await app.click("cancel-scan");
    else await app.click("topics-tab");
    expect(app.get("message").textContent).toBe("");
    expect(app.feedback()).not.toMatch(/Entrega aberta/);
  },
);

it.each([{ window: { confirm: () => false } }, { dbFailure: "write" }])(
  "mantém o servidor listado quando a remoção não se conclui %#",
  async (options) => {
    const app = await browser({
      linked: true,
      server,
      stored: { server },
      ...options,
    });
    await app.click("providers-tab");
    await app.click("forget");
    current(app, "providers");
    expect(list(app)).toEqual([server]);
    expect(app.indexedDB.data.get("device")).toBe(device);
  },
);

it.each(["providers-tab", "scan"])(
  "descarta a confirmação do convite ao limpar o campo com %s",
  async (id) => {
    const app = await browser({ server });
    await scan(app, code);
    expect(app.feedback()).toMatch(/Código lido/);
    if (id === "providers-tab") await app.click("topics-tab");
    await app.click(id);
    expect(app.get("code").value).toBe("");
    expect(app.feedback()).not.toMatch(/Código lido/);
  },
);
