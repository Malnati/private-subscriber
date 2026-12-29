/* global Request, Response, EventTarget, Event, console */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import worker from "./index.mjs";

const root = "https://notifications.aneety.com/";
const fixture = {
  ASSETS: {
    fetch: async () =>
      new Response("fixture", {
        headers: { "content-type": "text/javascript" },
      }),
  },
};

for (const file of [
  "",
  "app.js",
  "install.js",
  "invitations.js",
  "sw.js",
  "policy.js",
  "decoder.js",
]) {
  test("política de abertura e integridade na borda /" + file, async () => {
    const res = await worker.fetch(new Request(root + file), fixture);
    assert.equal(res.status, 200);
    assert.equal(res.headers.get("cache-control"), "no-store, no-transform");
    const policy = res.headers.get("content-security-policy");
    assert.match(policy, /(?:^|; )script-src 'self';/);
    assert.match(policy, /script-src-attr 'none'/);
    assert.doesNotMatch(policy, /unsafe-|zscaler|https:/);
    assert.equal(res.headers.get("location"), null);
    assert.equal(
      res.headers.get("permissions-policy"),
      "camera=(self), microphone=()",
    );
  });
}
for (const status of [302, 307]) {
  test("não propaga salto de navegação na raiz " + status, async () => {
    const res = await worker.fetch(new Request(root), {
      ASSETS: {
        fetch: async () =>
          Response.redirect("https://intermediate.invalid/", status),
      },
    });
    assert.equal(res.status, 502);
    assert.equal(res.headers.get("location"), null);
    assert.match(await res.text(), /\[ERRO\].*tente novamente/);
  });
}

test("o diagnóstico é carregado antes do leitor e a meta CSP continua restrita", async () => {
  const html = await readFile("src/frontend/public/push/index.html", "utf8");
  const position = html.indexOf('src="./policy.js"');
  assert(position > html.indexOf('http-equiv="Content-Security-Policy"'));
  assert(position < html.indexOf('src="./app.js"'));
  assert.match(html, /script-src 'self'; script-src-attr 'none'/);
  assert.doesNotMatch(html, /unsafe-eval|zscalerthree/);
});

test("o build aceita callbacks e recusa compilação de texto no pacote final", async (t) => {
  const { verifyScript } = await import("./verify-script.mjs");
  verifyScript(
    "const run = () => 1; setTimeout(run, 25); setInterval(() => run(), 10);",
  );
  for (const [kind, source] of [
    ["eval direto", "eval(input)"],
    ["eval indireto", "const f = eval; f(input)"],
    ["construtor", "new Function(input)"],
    ["função dinâmica", "Function(input)"],
    ["temporizador", "setTimeout('privateValue', 25)"],
    ["intervalo", "setInterval('privateValue', 25)"],
    ["sintaxe", "const bad = "],
  ]) {
    await t.test(kind, () => {
      assert.throws(
        () => verifyScript(source),
        (error) => {
          assert.match(error.message, /^\[ERRO\].*Revise/);
          assert.doesNotMatch(error.message, /privateValue|input/);
          return true;
        },
      );
    });
  }
});

test("relata eval local sem registrar o endereço do usuário nem duplicar avisos", async (t) => {
  const document = new EventTarget();
  document.location = { origin: root.slice(0, -1) };
  const warning = t.mock.method(console, "warn", () => {});
  const emit = (properties) =>
    document.dispatchEvent(
      Object.assign(new Event("securitypolicyviolation"), {
        blockedURI: "eval",
        effectiveDirective: "script-src",
        disposition: "enforce",
        sample: "privateValue",
        documentURI: root + "?privateValue",
        ...properties,
      }),
    );
  const previous = globalThis.document;
  globalThis.document = document;
  try {
    await import("../src/frontend/public/push/policy.js");
    for (const ignored of [
      { blockedURI: "inline" },
      { effectiveDirective: "style-src" },
      { disposition: "report" },
    ]) {
      emit(ignored);
    }
    assert.equal(warning.mock.callCount(), 0);
    for (const [sourceFile, expected] of [
      [root + "app.js?privateValue#invite=privateValue", "app.js"],
      ["https://external.invalid/app.js?privateValue", "externa"],
      ["", "não informada"],
      [root + "privateValue", "não identificada"],
      ["not a url", "origem inválida"],
    ]) {
      const before = warning.mock.callCount();
      emit({ sourceFile, lineNumber: before + 1 });
      emit({ sourceFile, lineNumber: before + 1 });
      assert.equal(warning.mock.callCount(), before + 1);
      const message = warning.mock.calls.at(-1).arguments.join(" ");
      assert.ok(message.includes(expected));
      assert.match(message, /^\[AVISO\].*Confira/);
      assert.doesNotMatch(
        message,
        /privateValue|external.invalid|https?:|invite=/,
      );
    }
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

for (const status of [200, 301, 404]) {
  test(
    "cache offline usa o caminho canônico da Cloudflare – " + status,
    async () => {
      const paths = [];
      const res = await worker.fetch(
        new Request(root + "offline.html?privateValue"),
        {
          ASSETS: {
            fetch: async (request) => {
              paths.push([request.url, request.redirect]);
              if (request.url.endsWith(".html"))
                return Response.redirect(root + "offline", 307);
              if (status === 301)
                return Response.redirect("https://outside.invalid/", 301);
              return new Response("offline", {
                status,
                headers: { "content-type": "text/html" },
              });
            },
          },
        },
      );
      assert.deepEqual(paths, [[root + "offline", "manual"]]);
      assert.equal(res.status, status === 301 ? 502 : status);
      assert.equal(res.headers.get("location"), null);
      assert.equal(res.headers.get("cache-control"), "no-store, no-transform");
      if (status === 200) assert.equal(await res.text(), "offline");
      else assert.match(await res.text(), /\[ERRO\].*tente novamente/);
    },
  );
}
