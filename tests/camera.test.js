import { expect, it } from "vitest";
import { browser, code, reject, server, settle } from "./browser.js";

async function scan(data, options) {
  const app = await browser(options);
  app.decode.mockReturnValue({ data });
  await app.click("scan");
  await app.tick(200);
  return app;
}

it("lê o convite localmente, encerra a câmera e limpa o código após 60 s", async () => {
  const app = await browser();
  app.decode.mockReturnValueOnce(null).mockReturnValue({ data: code });
  await app.click("scan");
  expect(app.navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({
    video: { facingMode: { ideal: "environment" } },
    audio: false,
  });
  expect(app.document.querySelector("main").inert).toBe(true);
  expect(app.document.activeElement).toBe(app.get("cancel-scan"));
  await app.tick(400);
  expect(app.canvas.drawImage).toHaveBeenCalledWith(
    app.get("camera"),
    0,
    0,
    960,
    540,
  );
  expect(app.get("code").value).toBe(code);
  expect(app.get("scan-panel").hidden).toBe(true);
  expect(app.document.activeElement).toBe(app.get("scan"));
  expect(app.track.stop).toHaveBeenCalledOnce();
  await app.tick(60000);
  expect(app.get("code").value).toBe("");
  expect(app.calls.map((c) => c.name)).toEqual([
    "reader.json",
    "app-start",
    "app-finish",
  ]);
});

it.each([server, `https://caixa.example.org/?provider=${server}/`])(
  "configura o servidor autorizado sem consumir o convite %#",
  async (qr) => {
    const app = await scan(qr, { server });
    expect(app.indexedDB.data.get("server")).toBe(server);
    expect(app.feedback()).toContain(server);
    expect(app.get("code").value).toBe("");
    expect(app.get("pair").disabled).toBe(false);
  },
);

it.each([
  [server, undefined],
  [server, "https://outro.example"],
  ["https://outro.example", "https://outro.example"],
  [`https://outro.example/?provider=${server}/`, server],
  ["https://caixa.example.org/?provider=https://outro.example/", server],
  ["inválido", server],
])("recusa QR não autorizado ou malformado %#", async (qr, address) => {
  const app = await scan(qr, { server: address });
  expect(app.indexedDB.store.put).not.toHaveBeenCalled();
  expect(app.get("scan-status").textContent).toMatch(/Confira o código/);
  expect(app.get("code").value).toBe("");
  await app.click("cancel-scan");
  expect(app.get("scan-panel").hidden).toBe(true);
});

it("libera nova tentativa se a gravação do servidor abortar", async () => {
  const app = await scan(server, { server, dbFailure: "provider-write" });
  expect(app.feedback()).toMatch(/Verifique o armazenamento/);
  expect(app.indexedDB.data.has("server")).toBe(false);
  expect(app.get("scan").disabled).toBe(false);
  expect(app.get("pair").disabled).toBe(false);
});

it.each([
  [(app) => (app.navigator.mediaDevices = undefined), /Abra o app em HTTPS/],
  [
    (app) =>
      app.navigator.mediaDevices.getUserMedia.mockRejectedValue({
        name: "NotAllowedError",
      }),
    /Autorize a câmera/,
  ],
  [
    (app) => app.get("camera").play.mockRejectedValue(Error()),
    /Feche outros apps/,
  ],
  [(app) => app.decode.mockImplementation(reject), /Feche outros apps/],
])(
  "orienta a entrada manual se a captura falhar %#",
  async (prepare, message) => {
    const app = await browser();
    prepare(app);
    await app.click("scan");
    await app.tick(200);
    expect(app.get("scan-status").textContent).toMatch(message);
    expect(app.get("camera").hidden).toBe(true);
    await app.click("scan");
    expect(app.document.querySelector("main").inert).toBe(false);
  },
);

it.each([
  ["tempo esgotado", (app) => app.tick(60000), /Tempo de leitura esgotado/],
  [
    "trilha encerrada",
    (app) => app.event(app.track, "ended"),
    /Câmera interrompida/,
  ],
  ["cancelamento", (app) => app.click("cancel-scan"), /Leitura encerrada/],
  [
    "saída da página",
    (app) => app.event(app.window, "pagehide"),
    /Leitura encerrada/,
  ],
  ["aba oculta", (app) => app.visibility(true), /Leitura encerrada/],
])(
  "libera a câmera e cancela novas leituras em caso de %s",
  async (_, stop, message) => {
    const app = await browser();
    await app.click("scan");
    await stop(app);
    expect(app.track.stop).toHaveBeenCalledOnce();
    expect(app.get("camera").srcObject).toBeNull();
    expect(app.get("scan-status").textContent).toMatch(message);
    app.decode.mockClear();
    await app.tick(1000);
    expect(app.decode).not.toHaveBeenCalled();
  },
);

it.each(["permissão", "vídeo"])(
  "ignora retorno tardio de %s após cancelar",
  async (stage) => {
    const app = await browser();
    const pending = Promise.withResolvers();
    const method =
      stage === "permissão"
        ? app.navigator.mediaDevices.getUserMedia
        : app.get("camera").play;
    method.mockReturnValue(pending.promise);
    await app.click("scan");
    await app.click("cancel-scan");
    pending.resolve(app.stream);
    await settle();
    await app.tick(500);
    expect(app.track.stop).toHaveBeenCalledOnce();
    expect(app.decode).not.toHaveBeenCalled();
    expect(app.get("scan-panel").hidden).toBe(true);
  },
);

it("descarta convite lido se o dispositivo já estiver vinculado", async () => {
  const app = await scan(code, { linked: true });
  expect(app.get("code").value).toBe("");
  expect(app.feedback()).toMatch(/revogue a chave antiga/);
  expect(app.requests("pair")).toHaveLength(0);
});
