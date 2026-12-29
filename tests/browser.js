import { readFileSync } from "node:fs";
import { setImmediate } from "node:timers/promises";
import { JSDOM } from "jsdom";
import { afterEach, vi } from "vitest";

const html = readFileSync(
  new URL("../frontend/standalone/push/index.html", import.meta.url),
  "utf8",
);
const host = "caixa.example.org";
export const server = "https://private-topic.aneety.com";
export const header = "X-Private-Topic-Server";
export const code = "aB-_".repeat(8);
export const device = { id: "01".repeat(16), key: { type: "private" } };
export const sessionToken = "s".repeat(43);
export const now = 1750000000;
export const item = {
  id: "m1",
  topic: "deploy",
  created: now - 1,
  expires: now + 119,
};
export const approved = { approved: true, topics: ["deploy"], items: [item] };
const bytes = (...values) => Uint8Array.from(values).buffer;
export const reject = () => {
  throw Error("Falha simulada");
};
export const settle = async () => {
  await vi.dynamicImportSettled();
  await setImmediate();
};

// A cifra simulada só transporta os dados da resposta até o mock de decrypt.
export function envelope(content) {
  return {
    wrapped: "AQ==",
    iv: "Ag==",
    ciphertext: Buffer.from(
      typeof content === "string" ? content : JSON.stringify(content),
    ).toString("base64url"),
  };
}

export function delivery(overrides = {}) {
  return {
    envelope: envelope("privada"),
    expires: item.expires,
    deletion: "token",
    ...overrides,
  };
}

function challenge(pair) {
  return {
    sealed: "AQ==",
    id: "desafio",
    options: pair
      ? { rp: { id: host }, user: { id: "-_8" } }
      : { rpId: host, allowCredentials: [{ id: "-_8" }] },
  };
}

function storage(entries, failure) {
  const data = new Map(Object.entries(entries));
  const store = {
    get: vi.fn((key) => ({ result: data.get(key) })),
    add: vi.fn((value, key) => data.set(key, value)),
    put: vi.fn((value, key) => data.set(key, value)),
    delete: vi.fn((key) => ({ result: data.delete(key) })),
    clear: vi.fn(() => ({ result: data.clear() })),
  };
  const db = {
    createObjectStore: vi.fn(),
    close: vi.fn(),
    transaction: vi.fn((name, mode) => {
      if (failure === "transaction") reject();
      const tx = { objectStore: () => store };
      const abort =
        failure === "abort" || (failure === "write" && mode === "readwrite");
      const before = new Map(data);
      queueMicrotask(() => {
        const targeted =
          failure === "provider-write" &&
          mode === "readwrite" &&
          data.has("app-key") &&
          before.has("app-key");
        if (abort || targeted) {
          data.clear();
          before.forEach((value, key) => data.set(key, value));
          tx.onabort();
        } else tx.oncomplete();
      });
      return tx;
    }),
  };
  const open = vi.fn(() => {
    const request = { result: db };
    queueMicrotask(() => {
      if (failure === "open") return request.onerror();
      if (open.mock.calls.length === 1 && !data.size) request.onupgradeneeded();
      request.onsuccess();
    });
    return request;
  });
  return { data, store, db, open };
}

export function subscription(key = 3) {
  return {
    options: { applicationServerKey: bytes(key) },
    toJSON: () => ({
      endpoint: "https://push.example.org",
      keys: { auth: "a", p256dh: "p" },
    }),
    unsubscribe: vi.fn().mockResolvedValue(true),
  };
}

let dom;
afterEach(() => {
  dom?.window.close();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.doUnmock("../frontend/standalone/push/decoder.js");
});

export async function browser(options = {}) {
  vi.resetModules();
  vi.useFakeTimers({
    now: now * 1000,
    toFake: [
      "Date",
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
    ],
  });
  dom = new JSDOM(html, {
    url: "https://" + host + "/" + (options.search ?? ""),
    pretendToBeVisual: true,
  });
  const { window } = dom;
  const { document, navigator, sessionStorage } = window;
  const listeners = vi.spyOn(document, "addEventListener");
  const get = (id) => document.getElementById(id);
  const event = (target, name, attrs = {}) =>
    target.dispatchEvent(Object.assign(new window.Event(name), attrs));
  const visibility = (hidden) => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: hidden,
    });
    event(document, "visibilitychange");
  };
  const location = {
    origin: window.location.origin,
    search: window.location.search,
    hostname: host,
    reload: vi.fn(),
  };
  const indexedDB = storage(
    { ...(options.linked && { device }), ...options.stored },
    options.dbFailure,
  );
  const credential = {
    id: "cred",
    rawId: bytes(251, 255),
    type: "public-key",
    response: {
      clientDataJSON: bytes(1),
      signature: bytes(255),
      userHandle: null,
    },
  };
  navigator.standalone = options.ios;
  navigator.credentials = {
    create: options.create ?? vi.fn().mockResolvedValue(credential),
    get: options.authenticate ?? vi.fn().mockResolvedValue(credential),
  };
  navigator.clipboard = { writeText: vi.fn().mockResolvedValue(undefined) };
  const subtle = {
    generateKey: vi
      .fn()
      .mockResolvedValue({ publicKey: {}, privateKey: device.key }),
    exportKey: vi.fn().mockResolvedValue(bytes(2)),
    decrypt: vi.fn(async ({ name }, key, value) =>
      name === "AES-GCM" ? value : bytes(5, 6),
    ),
    importKey: vi.fn().mockResolvedValue({ type: "secret" }),
    digest: vi.fn().mockResolvedValue(new Uint8Array(32).fill(1).buffer),
  };
  const push = {
    getSubscription: vi.fn().mockResolvedValue(options.existing ?? null),
    subscribe: vi.fn().mockResolvedValue(subscription()),
    ...options.push,
  };
  const close = vi.fn();
  const worker = {
    pushManager: push,
    getNotifications: vi.fn().mockResolvedValue([{ close }]),
  };
  if (options.worker !== false) {
    navigator.serviceWorker = {
      register: options.register ?? vi.fn().mockResolvedValue({}),
      ready: Promise.resolve(worker),
    };
  }
  const Notification = {
    permission: options.permission ?? "denied",
    requestPermission:
      options.requestPermission ??
      vi.fn(
        async () => (Notification.permission = options.answer ?? "granted"),
      ),
  };
  const routes = {
    "reader.json": () => ({
      origin: location.origin,
      rpId: host,
      storage: "cofre",
      ...options.config,
    }),
    "app-start": (body) => challenge(!body.identity),
    "app-finish": () => ({
      identity: { credential: "-_8", key: "AQI=", counter: 0 },
      device: device.id,
      session: sessionToken,
      expiresIn: 900,
    }),
    "app-logout": () => ({ ok: true }),
    enroll: () => ({
      envelope: envelope({
        device: device.id,
        session: sessionToken,
        expiresIn: 900,
      }),
    }),
    pair: () => challenge(true),
    unlock: () => challenge(false),
    session: () => ({ session: sessionToken, expiresIn: 900 }),
    connect: (body) => ({
      envelope: envelope({
        session: "z".repeat(43),
        expiresIn: 900,
        device: body.device ?? device.id,
      }),
    }),
    logout: () => ({ ok: true }),
    read: () => ({ id: "operation", sessionBound: true }),
    subscribe: () => ({ id: "operation", sessionBound: true }),
    unsubscribe: () => ({ id: "operation", sessionBound: true }),
    verify: () => ({
      device: device.id,
      session: sessionToken,
      expiresIn: 900,
      ok: true,
      ...delivery(),
    }),
    status: () => ({ envelope: envelope(approved) }),
    config: () => ({ key: "Aw" }),
    delete: () => ({ ok: true }),
    ack: () => ({}),
    confirm: () => ({}),
    ...options.routes,
  };
  const calls = [];
  const fetch = vi.fn(async (path, init) => {
    const name = path.replace(/^\/(vault\/)?/, "");
    const body = init.body && JSON.parse(init.body);
    calls.push({ name, body, init });
    const result = await routes[name](body, init.headers?.[header]);
    return {
      ok: result !== null && !result?.httpError,
      status: result?.httpError ?? (result === null ? 403 : 200),
      headers: new Headers({
        ...(options.server && { [header]: options.server }),
        ...(options.providers && {
          [header + "s"]: options.providers.join(","),
        }),
      }),
      json: async () => result,
    };
  });
  const track = new window.EventTarget();
  track.stop = vi.fn();
  const stream = { getTracks: () => [track] };
  navigator.mediaDevices = options.noMedia
    ? undefined
    : { getUserMedia: options.media ?? vi.fn().mockResolvedValue(stream) };
  const cameraPermission = Object.assign(new window.EventTarget(), {
    state: options.cameraPermission ?? "granted",
  });
  if (!options.noPermissions)
    navigator.permissions = {
      query:
        options.permissionQuery ?? vi.fn().mockResolvedValue(cameraPermission),
    };
  const video = get("camera");
  video.play = vi.fn().mockResolvedValue(undefined);
  Object.defineProperties(video, {
    videoWidth: { value: 1920 },
    videoHeight: { value: 1080 },
  });
  const canvas = {
    drawImage: vi.fn(),
    getImageData: vi.fn(() => ({ data: new Uint8ClampedArray(4) })),
  };
  window.HTMLCanvasElement.prototype.getContext = () => canvas;
  const decode = vi.fn();
  vi.doMock("../frontend/standalone/push/decoder.js", () => ({
    default: decode,
  }));
  Object.assign(window, {
    isSecureContext: true,
    PublicKeyCredential: class {},
    Notification,
    confirm: vi.fn(() => true),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    ...options.window,
  });
  if (options.embedded) dom.reconfigure({ windowTop: {} });
  if (options.newDevice)
    sessionStorage.setItem("new-device", options.newDevice);
  get("inbox").scrollIntoView = vi.fn();
  for (const id of options.buttons ?? []) {
    const button = document.createElement("button");
    button.id = id;
    document.body.append(button);
  }
  const mode = Object.assign(new window.EventTarget(), {
    matches: options.standalone ?? true,
  });
  const globals = {
    window,
    document,
    navigator,
    indexedDB,
    fetch,
    crypto: { subtle },
    location,
    Notification,
    matchMedia: () => mode,
  };
  for (const [key, value] of Object.entries(globals)) vi.stubGlobal(key, value);
  await import("../frontend/standalone/push/admin.js");
  await settle();
  return {
    ...globals,
    mode,
    cameraPermission,
    listeners,
    get,
    event,
    visibility,
    subtle,
    push,
    worker,
    close,
    routes,
    calls,
    track,
    stream,
    canvas,
    decode,
    requests: (name) => calls.filter((call) => call.name === name),
    feedback: () => get("feedback").textContent,
    row: () => get("deliveries").querySelector("button"),
    click: async (id) => {
      get(id).click();
      await settle();
    },
    tick: async (ms) => {
      await vi.advanceTimersByTimeAsync(ms);
      await settle();
    },
  };
}
