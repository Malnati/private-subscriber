import { expect, it, vi } from "vitest";
import {
  browser,
  device,
  sessionToken,
  server,
  header,
  settle,
  reject,
} from "./browser.js";

function locked(app) {
  expect(app.get("access").hidden).toBe(false);
  expect(app.get("workspace").hidden).toBe(true);
  expect(app.get("navigation").hidden).toBe(true);
  expect(app.get("reader").hidden).toBe(true);
  expect(app.row()).toBeNull();
  expect(app.get("message").textContent).toBe("");
}
it.each([false, undefined])(
  "barra uma aba mesmo com vínculo e câmera liberada, iOS %s",
  async (ios) => {
    const app = await browser({ linked: true, standalone: false, ios });
    locked(app);
    expect(app.get("install-state").textContent).toMatch(/aba/i);
    expect(app.fetch).not.toHaveBeenCalled();
    expect(app.navigator.credentials.get).not.toHaveBeenCalled();
    expect(app.navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
    app.event(app.window, "appinstalled");
    await settle();
    locked(app);
  },
);
it.each([{ standalone: true }, { standalone: false, ios: true }])(
  "aceita abertura pelo ícone e restringe o primeiro acesso ao cadastro %#",
  async (options) => {
    const app = await browser(options);
    expect(app.get("access").hidden).toBe(true);
    expect(app.get("key-state").textContent).toMatch(/confirmada/i);
    expect(app.get("pairing").hidden).toBe(false);
    expect(app.get("reader").hidden).toBe(true);
    expect(app.requests("status")).toHaveLength(0);
    expect(app.navigator.credentials.get).not.toHaveBeenCalled();
  },
);
it.each([
  { cameraPermission: "prompt" },
  { noPermissions: true },
  { permissionQuery: vi.fn(reject) },
])("confirma pelo fluxo de vídeo e solta a câmera %#", async (options) => {
  const app = await browser({ ...options, linked: true });
  expect(
    app.navigator.mediaDevices.getUserMedia,
  ).toHaveBeenCalledExactlyOnceWith({ video: true, audio: false });
  expect(app.track.stop).toHaveBeenCalledOnce();
  expect(app.get("access").hidden).toBe(true);
  expect(app.row()).toBeTruthy();
});
it.each([
  { cameraPermission: "denied" },
  { noMedia: true },
  { cameraPermission: "prompt", media: vi.fn(reject) },
  { noPermissions: true, media: vi.fn(async () => ({ getTracks: () => [] })) },
])("bloqueia se a câmera estiver indisponível %#", async (options) => {
  const app = await browser({ ...options, linked: true });
  locked(app);
  expect(app.get("camera-state").textContent).toMatch(/câmera|permi/i);
  expect(app.requests("unlock")).toHaveLength(0);
  expect(app.fetch).not.toHaveBeenCalled();
});
it("permite corrigir a permissão sem reinstalar e bloqueia ao revogar", async () => {
  const app = await browser({ linked: true, cameraPermission: "denied" });
  app.cameraPermission.state = "granted";
  await app.click("access-retry");
  expect(app.row()).toBeTruthy();
  await app.row().onclick();
  app.cameraPermission.state = "denied";
  app.event(app.cameraPermission, "change");
  await settle();
  locked(app);
  expect(app.requests("logout")).toHaveLength(1);
});
it("desbloqueia uma única vez e reutiliza a sessão na inscrição e em leituras consecutivas", async () => {
  const app = await browser({ linked: true, permission: "granted" });
  expect(app.requests("unlock")[0].body).toEqual({ device: device.id });
  expect(app.requests("session")).toHaveLength(1);
  expect(app.requests("session")[0].body.response.type).toBe("public-key");
  expect(
    app.navigator.credentials.get.mock.calls[0][0].publicKey.userVerification,
  ).toBe("required");
  for (let i = 0; i < 2; i++) {
    await app.row().onclick();
    expect(app.get("message").textContent).toBe("privada");
    await app.click("clear");
  }
  expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
  expect(app.requests("read")).toHaveLength(2);
  expect(app.requests("subscribe")).toHaveLength(1);
  for (const call of app.calls.filter((c) =>
    ["verify", "subscribe", "status", "read", "delete"].includes(c.name),
  )) {
    expect(call.init.headers["X-Private-Session"]).toBe(sessionToken);
    expect(call.body.response).toBeUndefined();
  }
  expect(
    app.window.localStorage.length + app.window.sessionStorage.length,
  ).toBe(0);
  expect([...app.indexedDB.data.keys()]).toEqual(["device"]);
  expect(app.document.body.textContent).not.toContain(sessionToken);
});
it.each([
  { authenticate: vi.fn(reject) },
  { routes: { unlock: () => null } },
  { routes: { unlock: () => ({ options: { rpId: "outro.example" } }) } },
  { routes: { session: () => null } },
  { routes: { session: () => ({ session: "bad", expiresIn: 900 }) } },
  { routes: { session: () => ({ session: sessionToken, expiresIn: 0 }) } },
])(
  "recusa abertura sem passkey validada e sem sessão válida %#",
  async (options) => {
    const app = await browser({ linked: true, ...options });
    locked(app);
    expect(app.requests("status")).toHaveLength(0);
    expect(app.requests("config")).toHaveLength(0);
    expect(app.indexedDB.data.get("device")).toBe(device);
    await app.tick(5000);
    expect(app.requests("unlock")).toHaveLength(1);
  },
);
it("repete a autenticação por gesto após cancelamento sem duplicar consultas", async () => {
  const app = await browser({ linked: true, routes: { session: () => null } });
  app.routes.session = () => ({ session: sessionToken, expiresIn: 900 });
  await app.click("access-retry");
  await app.tick(5000);
  expect(app.requests("status")).toHaveLength(2);
  expect(app.navigator.credentials.get).toHaveBeenCalledTimes(2);
});
it.each(["pagehide", "visibilitychange"])(
  "descarta autenticação tardia após %s",
  async (action) => {
    const pending = Promise.withResolvers();
    const app = await browser({
      linked: true,
      authenticate: vi.fn(() => pending.promise),
    });
    if (action === "pagehide") app.event(app.window, action);
    else app.visibility(true);
    pending.resolve({ id: "bad", response: {}, rawId: new Uint8Array() });
    await settle();
    locked(app);
    expect(app.requests("session")).toHaveLength(0);
    expect(app.requests("status")).toHaveLength(0);
  },
);
it.each(["status", "read", "verify", "delete"])(
  "encerra a sessão recusada em %s e nunca volta ao fluxo antigo",
  async (action) => {
    const app = await browser({ linked: true });
    app.routes[action] = () => ({ httpError: 401 });
    if (action === "status") await app.tick(5000);
    else {
      await app.row().onclick();
      if (action === "delete") await app.click("clear");
    }
    locked(app);
    expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
  },
);
it.each(["validade", "saída", "inatividade", "manual"])(
  "elimina o conteúdo e interrompe consultas após %s",
  async (reason) => {
    const app = await browser({
      linked: true,
      routes: { session: () => ({ session: sessionToken, expiresIn: 10 }) },
    });
    await app.row().onclick();
    if (reason === "saída") app.event(app.window, "pagehide");
    if (reason === "inatividade") {
      app.visibility(true);
      await app.tick(60000);
    }
    if (reason === "validade") await app.tick(10000);
    if (reason === "manual") await app.click("lock");
    locked(app);
    const count = app.calls.length;
    await app.tick(15000);
    expect(app.calls).toHaveLength(count);
    expect(app.indexedDB.data.get("device")).toBe(device);
  },
);
it("mantém a sessão ao alternar brevemente de app, ocultando a mensagem", async () => {
  const app = await browser({ linked: true });
  await app.row().onclick();
  app.visibility(true);
  await app.tick(1000);
  app.visibility(false);
  await settle();
  expect(app.get("message").textContent).toBe("");
  await app.row().onclick();
  expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
});
it("abre os dois Providers com uma autenticação e não mistura sessões", async () => {
  const extra = "https://extra.example";
  const app = await browser({
    linked: true,
    server,
    providers: [server, extra],
    stored: {
      server,
      ["server:" + extra]: extra,
      ["device:" + extra]: { ...device, id: "02".repeat(16) },
    },
  });
  expect(app.requests("status")).toHaveLength(2);
  expect(app.requests("connect")).toHaveLength(1);
  for (const button of app.get("deliveries").querySelectorAll("button"))
    await button.onclick();
  for (const call of app.requests("read"))
    expect(call.init.headers["X-Private-Session"]).toBe(
      call.init.headers[header] === server ? sessionToken : "z".repeat(43),
    );
  expect(app.requests("read")).toHaveLength(2);
  expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
});

it.each(["permission", "unlock"])(
  "retoma a inicialização interrompida em %s com novo gesto",
  async (stage) => {
    const hold = Promise.withResolvers();
    const options =
      stage === "permission"
        ? {
            cameraPermission: "prompt",
            media: vi.fn().mockReturnValueOnce(hold.promise),
          }
        : { authenticate: vi.fn().mockReturnValueOnce(hold.promise) };
    const app = await browser({ linked: true, ...options });
    app.visibility(true);
    hold.resolve(stage === "permission" ? app.stream : null);
    await settle();
    app.visibility(false);
    await settle();
    locked(app);
    expect(app.get("access-retry").hidden).toBe(false);
    expect(app.get("access-retry").disabled).toBe(false);
    expect(app.requests("status")).toHaveLength(0);
  },
);

it.each(["cancel", "write", "ok"])(
  "recupera vínculo revogado sem apagar outros dados %s",
  async (action) => {
    const app = await browser({
      linked: true,
      dbFailure: action === "write" ? "write" : undefined,
      window: { confirm: () => action !== "cancel" },
      routes: { unlock: () => ({ httpError: 410 }) },
    });
    locked(app);
    expect(app.get("reset-missing").hidden).toBe(false);
    await app.click("reset-missing");
    if (action === "ok") {
      expect(app.get("pairing").hidden).toBe(false);
      expect(app.indexedDB.data.has("device")).toBe(false);
    } else {
      locked(app);
      expect(app.indexedDB.data.get("device")).toBe(device);
    }
  },
);

it.each(["revoked", "offline"])(
  "uma conexão secundária recusada não interrompe a primeira %s",
  async (failure) => {
    const second = "https://extra.example";
    const app = await browser({
      linked: true,
      server,
      providers: [server, second],
      stored: {
        server,
        ["server:" + second]: second,
        ["device:" + second]: { ...device, id: "02".repeat(16) },
      },
      routes: {
        connect: failure === "offline" ? reject : () => ({ httpError: 410 }),
      },
    });
    expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
    expect(app.requests("status")).toHaveLength(1);
    expect(app.row()).toBeTruthy();
    await app.row().onclick();
    expect(app.get("message").textContent).toBe("privada");
    expect(app.requests("read")[0].init.headers[header]).toBe(server);
  },
);

it.each(["blocked", "retry"])(
  "um cadastro sem chave selecionado não contorna o desbloqueio %s",
  async (stage) => {
    const second = "https://extra.example";
    const app = await browser({
      linked: true,
      server,
      providers: [server, second],
      stored: { server, ["server:" + second]: second },
    });
    await app.click("providers-tab");
    app.get("provider-list").lastChild.querySelector("button").click();
    await app.click("lock");
    if (stage === "blocked")
      app.navigator.credentials.get.mockRejectedValueOnce(Error());
    await app.click("access-retry");
    expect(app.navigator.credentials.get).toHaveBeenCalledTimes(2);
    if (stage === "blocked") locked(app);
    else expect(app.row()).toBeTruthy();
  },
);

it.each(["expired", "manual"])(
  "ignora leitura tardia após encerrar a sessão %s",
  async (reason) => {
    const pending = Promise.withResolvers();
    const app = await browser({
      linked: true,
      routes: {
        verify: () => pending.promise,
        session: () => ({ session: sessionToken, expiresIn: 5 }),
      },
    });
    const read = app.row().onclick();
    await settle();
    if (reason === "manual") await app.click("lock");
    else await app.tick(5000);
    pending.resolve({ ok: true });
    await read;
    locked(app);
    expect(app.requests("status")).toHaveLength(1);
  },
);

it.each(["camera", "credential"])(
  "nega novas tentativas enquanto aguarda %s",
  async (stage) => {
    const pending = Promise.withResolvers();
    const app = await browser(
      stage === "camera"
        ? { cameraPermission: "prompt", media: vi.fn(() => pending.promise) }
        : { linked: true, authenticate: vi.fn(() => pending.promise) },
    );
    await app.click("access-retry");
    expect(app.navigator.credentials.get).toHaveBeenCalledTimes(
      stage === "camera" ? 0 : 1,
    );
    expect(app.navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(
      stage === "camera" ? 1 : 0,
    );
    pending.resolve(null);
    await settle();
    locked(app);
  },
);

it.each(["denied", "prompt"])(
  "interrompe o leitor aberto ao perder a permissão %s",
  async (state) => {
    const app = await browser({ linked: true });
    await app.click("scan");
    expect(app.get("scan-panel").hidden).toBe(false);
    app.cameraPermission.state = state;
    app.event(app.cameraPermission, "change");
    await settle();
    locked(app);
    expect(app.track.stop).toHaveBeenCalledOnce();
    expect(app.get("scan-panel").hidden).toBe(true);
    expect(app.document.querySelector("main").inert).toBe(false);
  },
);

it.each(["hide", "leave"])(
  "não inicia a biometria após perder o primeiro plano durante o desafio %s",
  async (reason) => {
    const challenge = Promise.withResolvers();
    const app = await browser({
      linked: true,
      routes: { unlock: () => challenge.promise },
    });
    if (reason === "hide") app.visibility(true);
    else app.event(app.window, "pagehide");
    challenge.resolve({
      id: "challenge",
      sealed: "AQ==",
      options: { rpId: "caixa.example.org", allowCredentials: [{ id: "-w" }] },
    });
    await settle();
    locked(app);
    expect(app.navigator.credentials.get).not.toHaveBeenCalled();
  },
);

it.each(["hide", "leave"])(
  "não conclui o acesso se a sessão chegar depois de sair %s",
  async (reason) => {
    const result = Promise.withResolvers();
    const app = await browser({
      linked: true,
      routes: { session: () => result.promise },
    });
    if (reason === "hide") app.visibility(true);
    else app.event(app.window, "pagehide");
    result.resolve({ session: sessionToken, expiresIn: 900 });
    await settle();
    locked(app);
    expect(app.requests("status")).toHaveLength(0);
  },
);

it.each(["denied", "revoked"])(
  "permite usar outro servidor para abrir o PWA se o primeiro Provider falhar %s",
  async (reason) => {
    const second = "https://extra.example";
    const app = await browser({
      linked: true,
      server,
      providers: [server, second],
      stored: {
        server,
        ["server:" + second]: second,
        ["device:" + second]: { ...device, id: "02".repeat(16) },
      },
      routes: {
        connect: () => ({ httpError: 403 }),
        session: (_, addr) =>
          addr === server
            ? { httpError: reason === "denied" ? 403 : 401 }
            : { session: sessionToken, expiresIn: 900 },
      },
    });
    locked(app);
    app.document.querySelector("[data-unlock]").click();
    await settle();
    expect(app.get("access").hidden).toBe(true);
    expect(app.requests("status").map((c) => c.init.headers[header])).toEqual([
      second,
    ]);
    expect(app.row()).toBeTruthy();
  },
);

it.each(["read", "status"])(
  "encerra somente a sessão recusada, mantendo a outra caixa em %s",
  async (action) => {
    const second = "https://extra.example";
    const app = await browser({
      linked: true,
      server,
      providers: [server, second],
      stored: {
        server,
        ["server:" + second]: second,
        ["device:" + second]: { ...device, id: "02".repeat(16) },
      },
    });
    const previous = app.routes[action];
    app.routes[action] = (body, addr) =>
      addr === server ? { httpError: 401 } : previous(body, addr);
    if (action === "read") await app.row().onclick();
    else await app.tick(5000);
    expect(app.get("access").hidden).toBe(true);
    expect(app.get("deliveries").querySelectorAll("button")).toHaveLength(1);
    expect(app.row().getAttribute("aria-label")).toContain(second);
    expect(app.document.querySelector("[data-unlock]").dataset.unlock).toBe(
      server,
    );
  },
);

it.each(["tab", "camera"])(
  "impede acesso se o contexto mudar enquanto o app está aberto %s",
  async (reason) => {
    const app = await browser({ linked: true });
    if (reason === "tab") {
      app.mode.matches = false;
      app.event(app.mode, "change");
    } else {
      app.cameraPermission.state = "denied";
      app.event(app.window, "pageshow");
    }
    await settle();
    locked(app);
    expect(app.requests("logout")).toHaveLength(1);
  },
);

it.each([
  { cameraPermission: "prompt" },
  { cameraPermission: "granted" },
  { standalone: false, ios: true },
])(
  "cria a passkey antes do convite com câmera liberada %#",
  async (options) => {
    const app = await browser(options);
    expect(app.navigator.credentials.create).toHaveBeenCalledOnce();
    expect(app.navigator.credentials.get).not.toHaveBeenCalled();
    expect(app.requests("app-finish")).toHaveLength(1);
    expect(app.indexedDB.data.get("app-key").identity.credential).toBe("-_8");
    expect(app.indexedDB.data.get("app-key").session).toBeUndefined();
    expect(app.get("access").hidden).toBe(true);
    expect(app.get("lock").hidden).toBe(false);
    expect(app.get("pairing").hidden).toBe(false);
    expect(app.requests("pair")).toHaveLength(0);
    expect(app.requests("status")).toHaveLength(0);
  },
);
it.each(["cancel", "rp", "storage", "server"])(
  "não abre o app antes de validar e guardar a chave inicial após %s",
  async (reason) => {
    const app = await browser({
      create: reason === "cancel" ? vi.fn(reject) : undefined,
      dbFailure: reason === "storage" ? "write" : undefined,
      routes:
        reason === "rp"
          ? { "app-start": () => ({ options: { rp: { id: "other" } } }) }
          : reason === "server"
            ? { "app-finish": () => null }
            : {},
    });
    locked(app);
    expect(app.get("access-retry").hidden).toBe(false);
    expect(app.get("access-retry").textContent).toMatch(/Criar chave/);
    expect(app.get("scan").hidden).toBe(true);
    expect(app.indexedDB.data.has("app-key")).toBe(false);
    if (reason === "rp")
      expect(app.navigator.credentials.create).not.toHaveBeenCalled();
  },
);
it.each(["lock", "expire"])(
  "autentica com a mesma passkey antes do primeiro Provider após %s",
  async (reason) => {
    const app = await browser();
    if (reason === "lock") await app.click("lock");
    else await app.tick(900000);
    locked(app);
    await app.click("access-retry");
    expect(app.navigator.credentials.create).toHaveBeenCalledOnce();
    expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
    expect(app.get("access").hidden).toBe(true);
    expect(app.requests("status")).toHaveLength(0);
  },
);
it.each(["hide", "camera"])(
  "descarta criação da passkey interrompida em %s",
  async (reason) => {
    const pending = Promise.withResolvers();
    const app = await browser({ create: vi.fn(() => pending.promise) });
    locked(app);
    if (reason === "hide") app.visibility(true);
    else {
      app.cameraPermission.state = "denied";
      app.event(app.cameraPermission, "change");
    }
    pending.resolve({ id: "x", rawId: new Uint8Array(), response: {} });
    await settle();
    locked(app);
    expect(app.requests("app-finish")).toHaveLength(0);
  },
);

it.each(["cancel", "server", "credential"])(
  "mantém passkey existente quando falha a reabertura sem Provider por %s",
  async (reason) => {
    const saved = {
      key: device.key,
      spki: "Ag==",
      identity: { credential: "-_8", key: "AQI=", counter: 0 },
    };
    const app = await browser({
      stored: { "app-key": saved },
      authenticate: reason === "cancel" ? vi.fn(reject) : undefined,
      routes:
        reason === "server"
          ? { "app-finish": reject }
          : reason === "credential"
            ? {
                "app-finish": () => ({
                  session: sessionToken,
                  expiresIn: 900,
                  identity: { ...saved.identity, key: "Aw==" },
                }),
              }
            : {},
    });
    locked(app);
    expect(app.navigator.credentials.get).toHaveBeenCalledOnce();
    expect(app.navigator.credentials.create).not.toHaveBeenCalled();
    expect(app.indexedDB.data.get("app-key")).toBe(saved);
    expect(app.get("access-retry").textContent).toBe("Desbloquear");
  },
);
it("retoma a criação por toque quando o sistema exige gesto do usuário", async () => {
  const create = vi
    .fn()
    .mockRejectedValueOnce(new DOMException("", "NotAllowedError"))
    .mockResolvedValueOnce({
      id: "-_8",
      type: "public-key",
      rawId: new Uint8Array([251, 255]),
      response: { clientDataJSON: new Uint8Array([1]) },
    });
  const app = await browser({ create });
  locked(app);
  await app.click("access-retry");
  expect(create).toHaveBeenCalledTimes(2);
  expect(app.requests("app-finish")).toHaveLength(1);
  expect(app.get("workspace").hidden).toBe(false);
  expect(app.subtle.generateKey).toHaveBeenCalledOnce();
});
it.each(["expiry", "permission"])(
  "descarta desafio preparado quando muda %s",
  async (reason) => {
    const create = vi
      .fn()
      .mockRejectedValue(new DOMException("", "NotAllowedError"));
    const app = await browser({ create });
    if (reason === "expiry") await app.tick(120000);
    else app.cameraPermission.state = "denied";
    await app.click("access-retry");
    locked(app);
    expect(app.requests("app-start")).toHaveLength(reason === "expiry" ? 2 : 1);
    expect(create).toHaveBeenCalledTimes(reason === "expiry" ? 2 : 1);
  },
);
