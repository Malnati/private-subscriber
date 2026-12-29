/* global URL */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { start, invited, clear } from "./invitations.mjs";

const root = "https://notifications.aneety.com/";
const server = "https://dev.ntfy.framey.aneety.com";
const catalog =
  root + "?server=" + encodeURIComponent(server) + "&topic=framey-grafana";
const invite = catalog + "#invite=" + "a".repeat(22) + "." + "b".repeat(43);
const html = await readFile("src/frontend/public/push/index.html", "utf8");

async function setup(t, options = {}) {
  const { window } = new JSDOM(html, { url: root });
  const { document, history } = window;
  const location = { origin: window.location.origin, replace: t.mock.fn() };
  const el = (id) => document.getElementById(id);
  Object.assign(globalThis, { document, history, location });
  t.after(() => {
    clear();
    window.close();
    for (const name of ["document", "history", "location"])
      delete globalThis[name];
  });
  const stop = t.mock.fn();
  const track = Object.assign(new window.EventTarget(), { stop });
  const stream = { getTracks: () => [track] };
  const getUserMedia = t.mock.fn(options.media ?? (async () => stream));
  if (!options.unavailable) window.navigator.mediaDevices = { getUserMedia };
  const video = el("camera");
  Object.defineProperties(video, {
    videoWidth: { value: 1280 },
    videoHeight: { value: 720 },
  });
  video.play = options.play ?? (async () => {});
  const drawImage = t.mock.fn();
  window.HTMLCanvasElement.prototype.getContext = () => ({
    drawImage,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
  });
  const ready = t.mock.fn();
  const load = t.mock.fn(
    options.load ??
      (async () => ({
        default: () => (options.text ? { data: options.text } : null),
      })),
  );
  const pending = new Map();
  let id = 0;
  window.setTimeout = (fn, ms) => {
    pending.set(++id, { fn, ms });
    return id;
  };
  window.clearTimeout = (key) => pending.delete(key);
  function tick(long = false) {
    const [key, task] = [...pending].find(
      ([, task]) => task.ms >= 10000 === long,
    );
    pending.delete(key);
    task.fn();
  }
  const say = t.mock.fn();
  start(new URL(options.initial ?? root), ready, say, false, load);
  const scan = el("scan");
  assert.equal(getUserMedia.mock.callCount(), 0);
  assert.equal(load.mock.callCount(), 0);
  return {
    window,
    location,
    el,
    scan,
    ready,
    say,
    getUserMedia,
    stop,
    stream,
    video,
    tick,
    pending,
    drawImage,
    track,
  };
}

for (const [label, text] of [
  ["catálogo", catalog],
  ["convite", invite],
]) {
  test(
    "câmera abre " + label + " e descarta imagens e credenciais",
    async (t) => {
      const f = await setup(t, { text });
      await f.scan.onclick();
      assert.deepEqual(f.getUserMedia.mock.calls[0].arguments[0], {
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      assert.equal(f.video.srcObject, f.stream);
      f.tick();
      assert.equal(f.drawImage.mock.callCount(), 1);
      assert.deepEqual(f.ready.mock.calls[0].arguments, [
        server,
        "framey-grafana",
      ]);
      assert.equal(invited(), text === invite);
      assert.equal(f.window.location.href, catalog);
      assert.equal(f.el("manual").hidden, text === invite);
      assert.equal(f.stop.mock.callCount(), 1);
      assert.equal(f.video.srcObject, null);
      assert.equal(f.pending.size, 0);
      assert.equal(f.el("picker").hidden, true);
      assert.ok(!f.window.document.body.textContent.includes("aaaaaaa"));
    },
  );
}

for (const [label, text] of [
  ["outra origem", catalog.replace("notifications.", "outside.")],
  ["servidor externo", catalog.replace("dev.ntfy.", "other.")],
  ["tópico duplicado", catalog + "&topic=outro"],
  ["fragmento malformado", catalog + "#invite=privateValue"],
  [
    "credencial na URL",
    catalog.replace("https://", "https://user:privateValue@"),
  ],
  ["texto livre", "privateValue"],
  ["protocolo inválido", "javascript:privateValue"],
]) {
  test("câmera rejeita " + label + " sem navegar", async (t) => {
    const f = await setup(t, { text });
    await f.scan.onclick();
    f.tick();
    assert.equal(f.ready.mock.callCount(), 0);
    assert.equal(f.window.location.href, root);
    assert.equal(f.stop.mock.callCount(), 1);
    assert.equal(f.el("import").hidden, false);
    assert.match(
      f.el("scan-status").textContent,
      /\[ERRO\].*QR Code.*(tente|use|leia)/i,
    );
    assert.doesNotMatch(f.el("scan-status").textContent, /privateValue/);
  });
}
const reject = async () => {
  throw new Error("privateValue");
};
for (const [label, options, opened] of [
  ["sem API", { unavailable: true }, 0],
  [
    "sem permissão",
    {
      media: async () => {
        throw Object.assign(new Error(), { name: "NotAllowedError" });
      },
    },
    0,
  ],
  ["câmera ocupada", { media: reject }, 0],
  ["falha de reprodução", { play: reject }, 1],
  ["falha do módulo de leitura", { load: reject }, 1],
  [
    "falha ao decodificar",
    {
      load: async () => ({
        default: () => {
          throw new Error("privateValue");
        },
      }),
    },
    1,
  ],
]) {
  test("orienta e permite tentar novamente após " + label, async (t) => {
    const f = await setup(t, options);
    await f.scan.onclick();
    if (f.video.srcObject) f.tick();
    assert.equal(f.stop.mock.callCount(), opened);
    assert.equal(f.pending.size, 0);
    assert.equal(f.scan.hidden, false);
    assert.match(
      f.el("scan-status").textContent,
      /^\[(?:ERRO|AVISO)\].*(?:cole|Cole)/,
    );
    assert.doesNotMatch(f.el("scan-status").textContent, /privateValue/);
  });
}
for (const action of [
  "cancelar",
  "segundo plano",
  "sair",
  "tempo esgotado",
  "câmera interrompida",
]) {
  test("libera a câmera ao " + action, async (t) => {
    const f = await setup(t);
    await f.scan.onclick();
    f.tick();
    assert.equal(f.stop.mock.callCount(), 0);
    if (action === "cancelar") f.el("cancel-scan").click();
    if (action === "segundo plano")
      f.window.document.dispatchEvent(new f.window.Event("visibilitychange"));
    if (action === "sair")
      f.window.dispatchEvent(new f.window.Event("pagehide"));
    if (action === "tempo esgotado") f.tick(true);
    if (action === "câmera interrompida")
      f.track.dispatchEvent(new f.window.Event("ended"));
    assert.equal(f.stop.mock.callCount(), 1);
    assert.equal(f.pending.size, 0);
    assert.equal(f.ready.mock.callCount(), 0);
    assert.equal(f.video.srcObject, null);
    assert.equal(f.scan.hidden, false);
    assert.match(f.el("scan-status").textContent, /^\[.*\].*QR Code/);
  });
}
test("cancelamento durante a permissão descarta a câmera tardia", async (t) => {
  const { promise, resolve } = Promise.withResolvers();
  const f = await setup(t, { media: () => promise });
  const opening = f.scan.onclick();
  f.el("cancel-scan").click();
  resolve(f.stream);
  await opening;
  assert.equal(f.stop.mock.callCount(), 1);
  assert.equal(f.video.srcObject, null);
  assert.equal(f.pending.size, 0);
});

for (const [label, value, valid] of [
  ["tópico", catalog, true],
  ["convite", invite, true],
  ["outra origem", catalog.replace("notifications.", "outside."), false],
  ["convite incompleto", catalog + "#invite=privateValue", false],
  ["texto arbitrário", "privateValue", false],
  ["tópico vazio", catalog.split("framey-grafana")[0], false],
]) {
  test("colar link sem câmera – " + label, async (t) => {
    const f = await setup(t, { unavailable: true });
    f.el("link").value = value;
    f.el("import").requestSubmit();
    assert.equal(f.el("link").value, "");
    assert.equal(f.ready.mock.callCount(), valid ? 1 : 0);
    assert.equal(f.window.location.href, valid ? catalog : root);
    assert.equal(invited(), value === invite);
    assert.equal(f.getUserMedia.mock.callCount(), 0);
    if (!valid)
      assert.match(f.say.mock.calls[0].arguments[0], /^\[ERRO\].*Cole/);
  });
}

test("uma segunda tentativa não reutiliza o vídeo da sessão cancelada", async (t) => {
  const { promise, resolve } = Promise.withResolvers();
  let attempts = 0;
  const f = await setup(t, {
    load: async () =>
      ++attempts === 1 ? promise : { default: () => ({ data: catalog }) },
  });
  const first = f.scan.onclick();
  await Promise.resolve();
  f.el("cancel-scan").click();
  await f.scan.onclick();
  resolve({ default: () => ({ data: invite }) });
  await first;
  f.tick();
  assert.equal(f.ready.mock.callCount(), 1);
  assert.equal(invited(), false);
  assert.equal(f.stop.mock.callCount(), 2);
  assert.equal(f.pending.size, 0);
});

for (const initial of [root, catalog, invite]) {
  test(
    "atalho de câmera visível no rodapé ao abrir " +
      (initial === root
        ? "o app"
        : initial === catalog
          ? "um tópico"
          : "um convite"),
    async (t) => {
      const f = await setup(t, { initial });
      assert.ok(f.scan.querySelector("svg"));
      assert.equal(f.scan.getAttribute("aria-label"), "Ler QR Code");
      assert.equal(f.scan.closest("[hidden]"), null);
      await f.scan.onclick();
      assert.equal(f.scan.closest("[hidden]"), null);
      assert.equal(f.scan.getAttribute("aria-expanded"), "true");
      f.scan.click();
      assert.equal(f.stop.mock.callCount(), 1);
      assert.equal(f.scan.getAttribute("aria-expanded"), "false");
      assert.equal(f.location.replace.mock.callCount(), 0);
      assert.equal(invited(), initial === invite);
    },
  );
}
for (const [label, text, valid] of [
  ["outro convite", invite.replace("framey-grafana", "framey-deploy"), true],
  ["outro tópico", catalog.replace("framey-grafana", "framey-deploy"), true],
  ["convite inválido", catalog + "#invite=bad", false],
  ["origem alheia", catalog.replace("notifications.", "outside."), false],
  ["servidor externo", catalog.replace("dev.ntfy.", "outside."), false],
  ["sem tópico", root, false],
]) {
  test("câmera com tópico selecionado – " + label, async (t) => {
    const f = await setup(t, { initial: catalog, text });
    await f.scan.onclick();
    f.tick();
    assert.equal(f.stop.mock.callCount(), 1);
    assert.equal(f.ready.mock.callCount(), 1);
    assert.equal(f.location.replace.mock.callCount(), valid ? 1 : 0);
    if (valid)
      assert.equal(f.location.replace.mock.calls[0].arguments[0], text);
    else assert.match(f.el("scan-status").textContent, /\[ERRO\].*QR Code/);
  });
}
