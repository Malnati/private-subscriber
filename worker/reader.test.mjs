/* global Request,Response,URL,btoa,structuredClone */
import test from "node:test";
import assert from "node:assert/strict";
import worker, { Invite } from "./index.mjs";

const origin = "https://notifications.aneety.com";
const server = "dev.ntfy.framey.aneety.com";
const device = "Basic " + btoa("test-reader:example");
function fixture(t) {
  const records = new Map();
  const objects = new Map();
  const env = {
    INVITES: {
      idFromName: (id) => id,
      get(id) {
        if (!objects.has(id)) {
          let queue = Promise.resolve();
          const obj = new Invite(
            {
              blockConcurrencyWhile(fn) {
                queue = queue.then(fn);
                return queue;
              },
              storage: {
                get: async () => structuredClone(records.get(id)),
                put: async (_, value) => records.set(id, value),
                setAlarm: async () => {},
                deleteAll: async () => records.delete(id),
              },
            },
            env,
          );
          objects.set(id, {
            fetch: (url, options) => obj.fetch(new Request(url, options)),
            alarm: () => obj.alarm(),
          });
        }
        return objects.get(id);
      },
    },
  };
  const upstream = t.mock.method(globalThis, "fetch", async (path, options) => {
    if (options.headers.Authorization !== device)
      return new Response(null, { status: 403 });
    if (path === "https://" + server + "/alerts/json")
      return new Response('{"event":"open"}\n');
    return Response.json({ success: true });
  });
  async function api(
    action,
    auth = device,
    { topic = "alerts", host = server, body, source = origin } = {},
  ) {
    const url = origin + "/api/" + host + "/" + topic + "/" + action;
    const method = ["auth", "json", "config"].includes(action) ? "GET" : "POST";
    const headers = { Origin: source, Authorization: auth };
    if (body)
      Object.assign(headers, {
        "content-type": "application/json",
        "content-length": String(JSON.stringify(body).length),
      });
    return worker.fetch(
      new Request(url, { method, headers, body: JSON.stringify(body) }),
      env,
    );
  }
  return { api, upstream, objects, records };
}

test("recusa destinos externos, origens cruzadas e operações de escrita", async (t) => {
  const { api, upstream } = fixture(t);
  for (const args of [
    { host: "evil.example" },
    { host: server + ".example" },
    { topic: "a,b" },
    { source: "https://other.example" },
  ])
    assert(!(await api("invite", device, args)).ok);
  assert.equal((await api("publish")).status, 405);
  assert.equal(upstream.mock.callCount(), 0);
});

test("recusa convite sem permissão e não segue redirecionamento", async (t) => {
  const { api, upstream, records } = fixture(t);
  assert.equal((await api("invite", "Basic ZmFrZQ==")).status, 403);
  upstream.mock.mockImplementationOnce(async () =>
    Response.redirect("https://other.example"),
  );
  assert.equal((await api("invite")).status, 502);
  assert.equal(upstream.mock.calls[1].arguments[1].redirect, "manual");
  assert.equal(records.size, 0);
});

test("convite criptografado expira e é removido pelo alarme", async (t) => {
  const { api, objects, records } = fixture(t);
  const { ticket } = await (await api("invite")).json();
  const [record] = records.values();
  assert.deepEqual(Object.keys(record).sort(), ["ciphertext", "iv", "until"]);
  assert(record.until > Date.now() && record.until <= Date.now() + 600000);
  record.until = 0;
  assert.equal((await api("claim", "Bearer " + ticket)).status, 410);
  await [...objects.values()][0].alarm();
  assert.equal(records.size, 0);
});

test("apenas uma sessão, limitada ao servidor e tópico do convite", async (t) => {
  const { api, records } = fixture(t);
  const { ticket } = await (await api("invite")).json();
  const auth = "Bearer " + ticket;
  assert.equal((await api("json", auth)).status, 403);
  assert.equal((await api("claim", auth, { topic: "private" })).status, 403);
  const claims = await Promise.all([api("claim", auth), api("claim", auth)]);
  assert.equal(claims.filter((r) => r.ok).length, 1);
  const { session } = await claims.find((r) => r.ok).json();
  const key = "Bearer " + session;
  assert.notEqual(key, auth);
  assert(!(await api("claim", key)).ok);
  assert(!(await api("invite", key)).ok);
  assert(!(await api("json", key, { topic: "private" })).ok);
  assert(!(await api("json", key, { host: "ntfy.framey.aneety.com" })).ok);
  assert((await api("auth", key)).ok);
  assert.equal(await (await api("json", key)).text(), '{"event":"open"}\n');
  assert((await api("close", key)).ok);
  assert.equal(records.size, 0);
  assert(!(await api("auth", key)).ok);
});

test("Web Push não permite incluir tópicos extras nem endpoints arbitrários", async (t) => {
  const { api, upstream } = fixture(t);
  const body = {
    endpoint: "https://web.push.apple.com/fixture",
    auth: "example",
    p256dh: "public",
    topics: ["alerts"],
  };
  for (const change of [
    { topics: ["alerts", "other"] },
    { endpoint: "https://other.example/" },
    { endpoint: "https://push.apple.com.invalid" },
  ])
    assert.equal(
      (await api("subscribe", device, { body: { ...body, ...change } })).status,
      400,
    );
  assert((await api("subscribe", device, { body })).ok);
  assert.equal(upstream.mock.callCount(), 1);
  assert.deepEqual(JSON.parse(upstream.mock.calls[0].arguments[1].body), body);
});

test("manifesto conserva o destino sem incluir o convite", async () => {
  const env = {
    ASSETS: { fetch: async () => Response.json({ start_url: "./" }) },
  };
  const response = await worker.fetch(
    new Request(
      origin +
        "/app.webmanifest?server=https://" +
        server +
        "&topic=alerts&invite=secret",
    ),
    env,
  );
  const url = new URL((await response.json()).start_url, origin);
  assert.equal(url.searchParams.get("topic"), "alerts");
  assert.equal(url.searchParams.get("server"), "https://" + server);
  assert.equal(url.searchParams.size, 2);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

for (const route of ["/", "/?topic=alerts", "/offline.html"]) {
  test("HTML sem injeção de scripts externos em " + route, async () => {
    const response = await worker.fetch(new Request(origin + route), {
      ASSETS: {
        fetch: async () =>
          new Response("<main></main>", {
            headers: { "content-type": "text/html" },
          }),
      },
    });
    assert.equal(response.status, 200);
    assert.match(response.headers.get("cache-control"), /no-transform/);
    const policy = response.headers.get("content-security-policy");
    assert.match(policy, /default-src 'self'/);
    assert.doesNotMatch(policy, /cloudflareinsights|unsafe-inline|https:/);
  });
}
for (const failure of ["absent", "unavailable"]) {
  test("erro no HTML sem detalhes privados " + failure, async () => {
    const response = await worker.fetch(new Request(origin + "/"), {
      ASSETS: {
        fetch: async () => {
          if (failure === "absent") return new Response(null, { status: 404 });
          throw Error("private-detail");
        },
      },
    });
    assert.equal(response.status, failure === "absent" ? 404 : 502);
    const text = await response.text();
    assert.match(text, /\[ERRO\].*tente novamente/i);
    assert.doesNotMatch(text, /private-detail/);
  });
}

test("bloqueia canais administrativos e push temporário antes do ntfy", async (t) => {
  const { api, upstream } = fixture(t);
  for (const topic of [
    "framey-admin",
    "framey-admin-security",
    "framey-logto-otp",
  ]) {
    for (const action of ["auth", "json", "invite"])
      assert(!(await api(action, device, { topic })).ok);
  }
  const topic = "framey-test-fixture";
  assert(
    !(
      await api("subscribe", device, {
        topic,
        body: {
          endpoint: "https://web.push.apple.com/example",
          auth: "a",
          p256dh: "b",
          topics: [topic],
        },
      })
    ).ok,
  );
  assert.equal(upstream.mock.callCount(), 0);
});
test("acumula apenas tópicos já autorizados no mesmo navegador e servidor", async (t) => {
  const { api, upstream, records } = fixture(t);
  const send = (topic, auth = "mock", user = device) =>
    api("subscribe", user, {
      topic,
      body: {
        endpoint: "https://web.push.apple.com/example",
        auth,
        p256dh: "key",
        topics: [topic],
      },
    });
  const topics = () =>
    JSON.parse(upstream.mock.calls.at(-1).arguments[1].body).topics;
  assert((await send("one")).ok);
  assert(!(await send("denied", "mock", "Basic YTpi")).ok);
  assert((await send("two")).ok);
  assert.deepEqual(topics(), ["one", "two"]);
  assert((await send("two")).ok);
  assert.deepEqual(topics(), ["one", "two"]);
  assert((await send("three", "other")).ok);
  assert.deepEqual(topics(), ["three"]);
  assert.doesNotMatch(
    JSON.stringify([...records.values()]),
    /apple|mock|Basic/,
  );
});
