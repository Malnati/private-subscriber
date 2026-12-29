/* global Request,Response,URL */
import test from "node:test";
import assert from "node:assert/strict";
import worker from "./index.mjs";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

const site = "https://notifications.ricardomalnati.workers.dev";
const ordinary = "https://notifications.aneety.com";
const env = {
  ASSETS: {
    fetch: async (request) => new Response(new URL(request.url).pathname),
  },
};
function post(path, origin = site, body = "{}") {
  return worker.fetch(
    new Request(site + "/vault/" + path, {
      method: "POST",
      body,
      headers: {
        "content-length": String(body.length),
        "content-type": "application/json",
        origin,
        Authorization: "Bearer mock",
        cookie: "mock=private",
      },
    }),
    env,
  );
}
test("isola leitor, manifesto e service worker de dev", async () => {
  for (const [path, target] of [
    ["/", "/admin"],
    ["/sw.js", "/admin-sw.js"],
    ["/app.webmanifest", "/admin.webmanifest"],
  ]) {
    const response = await worker.fetch(new Request(site + path), env);
    assert.equal(await response.text(), target);
    assert.match(response.headers.get("cache-control"), /no-store/);
    assert.doesNotMatch(
      response.headers.get("content-security-policy"),
      /unsafe-/,
    );
  }
  for (const url of [
    site + "/app.js",
    site + "/?code=private",
    ordinary + "/admin.js",
    ordinary + "/vault/read",
  ]) {
    assert.equal((await worker.fetch(new Request(url), env)).ok, false);
  }
});
test("proxy envia apenas JSON para a rota de dev e descarta cookies", async (t) => {
  const upstream = t.mock.method(globalThis, "fetch", async () =>
    Response.json({ key: "test" }, { headers: { "set-cookie": "untrusted" } }),
  );
  for (const action of [
    "config",
    "pair",
    "read",
    "verify",
    "subscribe",
    "unsubscribe",
  ]) {
    const r = await post(action);
    assert.equal(r.status, 200);
    const [url, options] = upstream.mock.calls.at(-1).arguments;
    assert.equal(url, "https://dev.api.framey.aneety.com/sso/vault/" + action);
    assert.equal(options.redirect, "manual");
    assert.equal(options.cache, "no-store");
    assert.doesNotMatch(JSON.stringify(options.headers), /private|Bearer/);
    assert.equal(r.headers.get("set-cookie"), null);
  }
  for (const args of [
    ["pair", ordinary],
    ["pair", site, "x".repeat(16385)],
    ["pair?token=x"],
    ["approve"],
    ["pair", site, "bad"],
  ])
    assert.equal((await post(...args)).ok, false);
  assert.equal(upstream.mock.callCount(), 6);
});
test("oculta erro, salto e falta de rede na troca", async (t) => {
  const upstream = t.mock.method(globalThis, "fetch");
  for (const response of [
    Response.redirect(ordinary),
    new Response("private", { status: 401 }),
    null,
  ]) {
    upstream.mock.mockImplementation(async () => {
      if (!response) throw Error("private");
      return response;
    });
    const res = await post("pair");
    assert(!res.ok);
    assert.doesNotMatch(await res.text(), /private/);
  }
});
for (const admin of [true, false])
  test(
    "avisos não expõem conteúdo mesmo com preferências antigas " + admin,
    async () => {
      const source = await readFile(
        "src/frontend/public/push/" + (admin ? "admin-" : "") + "sw.js",
        "utf8",
      );
      const events = {},
        shown = [],
        sent = [];
      const scope = site + "/";
      const prefs = { topic: "framey-admin", preview: true, server: ordinary };
      const self = {
        addEventListener: (key, fn) => (events[key] = fn),
        registration: {
          scope,
          showNotification: (...args) => shown.push(args),
        },
        clients: {
          matchAll: async () => [
            { url: scope, postMessage: (data) => sent.push(data) },
          ],
        },
      };
      runInNewContext(source, {
        URL,
        self,
        caches: {
          open: async () => ({ match: async () => Response.json(prefs) }),
        },
      });
      for (const value of [
        "framey-admin",
        "framey-admin-security",
        "framey-logto-otp",
        "framey-test-fixture",
        null,
      ]) {
        prefs.topic = value;
        let done;
        events.push({
          waitUntil: (p) => (done = p),
          data: {
            json: () => {
              if (!value) throw Error();
              return {
                event: "message",
                subscription_id: ordinary + "/" + value,
                message: {
                  topic: value,
                  title: "private",
                  message: "private",
                  event: "message",
                },
              };
            },
          },
        });
        await done;
      }
      assert.equal(shown.length, 5);
      assert.doesNotMatch(JSON.stringify([shown, sent]), /private/);
      assert.equal(sent.length, 0);
    },
  );

test("chave não exportável e autenticação da mensagem por aparelho", async () => {
  const { deviceKeys, openEnvelope, base64 } = await import("./keys.mjs");
  const {
    webcrypto: { subtle },
  } = await import("node:crypto");
  const keys = await deviceKeys();
  assert.equal(keys.privateKey.extractable, false);
  await assert.rejects(subtle.exportKey("pkcs8", keys.privateKey));
  const aes = await subtle.generateKey({ name: "AES-GCM", length: 256 }, true, [
    "encrypt",
  ]);
  const iv = new Uint8Array(12);
  const box = {
    wrapped: base64(
      await subtle.encrypt(
        { name: "RSA-OAEP" },
        keys.publicKey,
        await subtle.exportKey("raw", aes),
      ),
    ),
    iv: base64(iv),
    ciphertext: base64(
      await subtle.encrypt(
        { name: "AES-GCM", iv },
        aes,
        new Uint8Array([97, 98, 99]),
      ),
    ),
  };
  assert.equal(await openEnvelope(keys.privateKey, box), "abc");
  await assert.rejects(
    openEnvelope(keys.privateKey, {
      ...box,
      iv: base64(new Uint8Array(12).fill(1)),
    }),
  );
  await assert.rejects(
    openEnvelope(keys.privateKey, { ...box, wrapped: "invalid" }),
  );
});
test("exibição expira, fecha e descarta respostas tardias", async () => {
  const { display } = await import("./keys.mjs");
  const text = { textContent: "" },
    panel = { hidden: true };
  let callback, ms;
  const screen = display(text, panel, {
    setTimeout: (fn, time) => {
      callback = fn;
      ms = time;
    },
    clearTimeout: () => {},
  });
  screen.show("secret", screen.version());
  assert.equal(ms, 30000);
  assert.equal(panel.hidden, false);
  callback();
  assert.equal(text.textContent, "");
  const old = screen.version();
  screen.hide();
  assert.throws(() => screen.show("secret", old));
  assert.throws(() => screen.show("", screen.version()));
  assert.equal(panel.hidden, true);
  assert.equal(text.textContent, "");
});

test("interrompe verificação sem presença, com desafio adulterado ou ID divergente", async (t) => {
  const { authorize, deviceKeys, base64 } = await import("./keys.mjs");
  const {
    webcrypto: { subtle },
  } = await import("node:crypto");
  const keys = await deviceKeys();
  const sealed = base64(
    await subtle.encrypt(
      { name: "RSA-OAEP" },
      keys.publicKey,
      new Uint8Array(32),
    ),
  );
  const api = t.mock.fn(async (action) =>
    action === "verify"
      ? { device: "forged" }
      : {
          id: "test",
          sealed,
          options: { user: { id: "YQ" }, allowCredentials: [] },
        },
  );
  const create = t.mock.fn(async () => ({
    rawId: new Uint8Array(24),
    response: { clientDataJSON: new Uint8Array(12) },
  }));
  await assert.rejects(
    authorize(api, { create }, "pair", keys.privateKey, {}, () => {
      throw Error();
    }),
  );
  assert.equal(api.mock.callCount(), 1);
  await assert.rejects(
    authorize(api, { create }, "pair", keys.privateKey, {}, () => {}),
  );
  assert.equal(api.mock.callCount(), 3);
  await assert.rejects(
    authorize(
      async () => ({ sealed: "AA==", options: {} }),
      { create },
      "pair",
      keys.privateKey,
      {},
      () => {},
    ),
  );
  assert.equal(create.mock.callCount(), 2);
});
