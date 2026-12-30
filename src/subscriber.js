// The first deployment can precede Private Topic. Never infer an upstream
// from the request, a QR code or the hostname of this Worker.
const serverHeader = "X-Private-Topic-Server";

function validOrigin(value) {
  return (
    typeof value === "string" &&
    value.startsWith("https://") &&
    URL.canParse(value) &&
    new URL(value).origin === value
  );
}

function readers(env) {
  const services = new Map([[env.TOPIC_ORIGIN, env.READER]]);
  const bound = new Set(["READER"]);
  for (const [address, name] of Object.entries(env.TOPIC_PROVIDERS ?? {})) {
    if (
      typeof name !== "string" ||
      !/^READER_[A-Z0-9_]+$/.test(name) ||
      bound.has(name) ||
      !validOrigin(address) ||
      services.has(address) ||
      typeof env[name]?.fetch !== "function"
    )
      continue;
    services.set(address, env[name]);
    bound.add(name);
  }
  return services;
}

function error(status) {
  return Response.json({ error: "Leitor indisponível." }, { status });
}

// Only the source sees the session. Forward the verified identity via RPC
// and reconstruct the request without source credentials or cookies.
async function connect(request, source, target, enroll) {
  if (!source || (!enroll && source === target)) return error(403);
  const origin = request.headers.get("Origin");
  const session = request.headers.get("X-Private-Session");
  const grant = enroll
    ? await source.enrollment(origin, session)
    : await source.identity(
        origin,
        request.headers.get("X-Private-Device"),
        session,
      );
  if (grant.status !== 200) return error(grant.status);
  const clean = new Request(request.url, {
    method: "POST",
    headers: {
      Origin: origin,
      "Content-Type": request.headers.get("Content-Type") ?? "",
    },
    body: request.body,
    duplex: "half",
  });
  return target.connectApp(clean, grant.body);
}

async function api(request, env, url) {
  const config = url.pathname === "/reader.json";
  if (url.search || request.method !== (config ? "GET" : "POST"))
    return error(400);
  if (!config && request.headers.get("Origin") !== url.origin)
    return error(403);

  const services = readers(env);
  const selected = request.headers.get(serverHeader) ?? env.TOPIC_ORIGIN;
  const service = services.get(selected);
  if (!service) return error(403);
  const enroll = url.pathname === "/vault/enroll";
  if (enroll || url.pathname === "/vault/connect") {
    const source = enroll
      ? env.READER
      : services.get(request.headers.get("X-Private-Source"));
    return connect(request, source, service, enroll);
  }
  const response = await service.fetch(request);
  if (!config || !response.ok) return response;
  const result = new Response(response.body, response);
  result.headers.set(serverHeader, selected);
  result.headers.set(serverHeader + "s", [...services.keys()].join(","));
  return result;
}

const setup = `<!doctype html>
<html lang="pt-BR"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Configurar Private Subscriber</title>
<link rel="stylesheet" href="/style.css">
<header><div class="wrap"><img src="/icon.svg" width="44" height="44" alt="">Private Subscriber</div></header>
<main class="wrap"><section class="intro">
<h1>Conecte o Private Topic</h1>
<p>O aplicativo foi publicado. Para abrir a caixa, o administrador precisa configurar o leitor.</p>
</section><section class="card"><h2>Configuração do Worker</h2>
<p>Defina <code>TOPIC_ORIGIN</code> e vincule <code>READER</code> à entrada <code>Reader</code> do Private Topic. Depois, publique novamente.</p>
<a href="https://github.com/Malnati/private-subscriber/blob/main/docs/cloudflare.md">Guia de implantação</a>
</section></main></html>`;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const reader =
      url.pathname === "/reader.json" || url.pathname.startsWith("/vault/");
    const configured =
      validOrigin(env.TOPIC_ORIGIN) && typeof env.READER?.fetch === "function";
    let response;
    if (reader) {
      response = configured
        ? await api(request, env, url).catch(() => error(503))
        : error(503);
    } else {
      const home = url.pathname === "/" || url.pathname === "/index.html";
      if (home && !configured) {
        response = new Response(setup, {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        });
      } else {
        if (home) url.pathname = "/index.html";
        response = await env.ASSETS.fetch(new Request(url, request));
      }
    }
    const result = new Response(response.body, response);
    result.headers.set("X-Content-Type-Options", "nosniff");
    result.headers.set("Referrer-Policy", "no-referrer");
    result.headers.set("Content-Security-Policy", "frame-ancestors 'none'");
    result.headers.set("Cache-Control", reader ? "no-store" : "no-cache");
    if (url.pathname === "/app.webmanifest")
      result.headers.set("Content-Type", "application/manifest+json");
    return result;
  },
};
