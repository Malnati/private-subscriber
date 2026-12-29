/* global URL, URLSearchParams, Response, Request, fetch, crypto, btoa, atob, TextDecoder, TextEncoder */
import { protectedReader, protectedOrigin } from "./protected.mjs";
import { destination } from "./destination.mjs";

const headers = {
  "Cache-Control": "no-store",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "Permissions-Policy": "camera=(self), microphone=()",
  "X-Frame-Options": "DENY",
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; script-src-attr 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src 'self'; worker-src 'self'",
};
const fail = (status) => new Response(null, { status, headers });
const json = (value) => Response.json(value, { headers });
const random = (size) => crypto.getRandomValues(new Uint8Array(size));
const encode = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const tokenPattern = /^Bearer ([\w-]{22})\.([\w-]{43})$/;

// The caller supplies one topic only. Serialize updates for this browser.
// The ntfy ACL is checked again for every topic in the combined request.
async function route(target, action, auth, payload, env) {
  if (!payload) return ntfy(target, action, auth);
  const input = JSON.stringify([target.server, payload.endpoint, payload.auth]);
  const id =
    "push:" +
    encode(
      new Uint8Array(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input)),
      ),
    );
  return env.INVITES.get(env.INVITES.idFromName(id)).fetch(
    "https://invite.internal/push",
    { method: "POST", body: JSON.stringify({ target, action, auth, payload }) },
  );
}

async function ntfy(target, action, auth, payload) {
  const { server, topic } = target;
  const path =
    action === "config"
      ? "/v1/config"
      : ["subscribe", "remove"].includes(action)
        ? "/v1/webpush"
        : "/" + topic + "/" + action;
  const response = await fetch(server + path, {
    method:
      action === "subscribe" ? "POST" : action === "remove" ? "DELETE" : "GET",
    redirect: "manual",
    headers: {
      ...(auth && { Authorization: auth }),
      ...(payload && { "Content-Type": "application/json" }),
      "Accept-Encoding": "identity",
    },
    body: payload && JSON.stringify(payload),
    cache: "no-store",
  });
  if (!response.ok)
    return fail(
      [401, 403, 429].includes(response.status) ? response.status : 502,
    );
  if (action === "json")
    return new Response(response.body, {
      headers: { ...headers, "Content-Type": "application/x-ndjson" },
    });
  const data = await response.json();
  if (action === "config")
    return json({
      enable_web_push: data.enable_web_push === true,
      web_push_public_key: data.web_push_public_key,
    });
  return data.success === true ? json({ success: true }) : fail(502);
}

// Only the holder of the fragment (or the rotated session key) can open this record.
async function aes(secret) {
  const bytes = Uint8Array.from(
    atob(secret.replaceAll("-", "+").replaceAll("_", "/")),
    (c) => c.charCodeAt(0),
  );
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

export class Invite {
  constructor(state, env) {
    this.env = env;
    this.state = state;
  }

  async alarm() {
    const record = await this.state.storage.get("record");
    if (record && record.until <= Date.now())
      await this.state.storage.deleteAll();
    else if (record) await this.state.storage.setAlarm(record.until);
  }

  async save(target, auth, phase, ttl) {
    const secret = encode(random(32)),
      iv = random(12);
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      await aes(secret),
      new TextEncoder().encode(JSON.stringify({ ...target, auth, phase })),
    );
    const until = Date.now() + ttl;
    await this.state.storage.setAlarm(until);
    await this.state.storage.put("record", { iv, ciphertext, until });
    return secret;
  }

  async fetch(request) {
    const { target, action, auth, payload, id, secret } = await request.json();
    if (request.url === "https://invite.internal/push") {
      return this.state.blockConcurrencyWhile(async () => {
        const storage = this.state.storage;
        if (action === "remove") {
          const result = await ntfy(target, action, null, payload);
          if (result.ok) await storage.deleteAll();
          return result;
        }
        const record = await storage.get("record");
        const previous = record?.until > Date.now() ? record.topics : [];
        const topics = [...new Set([...previous, target.topic])];
        if (topics.length > 50) return fail(400);
        const result = await ntfy(target, action, auth, { ...payload, topics });
        if (!result.ok) return result;
        const until = Date.now() + 60 * 86400000;
        await storage.setAlarm(until);
        await storage.put("record", { until, topics });
        return json({ success: true, topics });
      });
    }
    // Serialize claims through the key rotation, never through the live stream.
    const result = await this.state.blockConcurrencyWhile(async () => {
      const record = await this.state.storage.get("record");
      if (action === "invite") {
        if (record) return fail(409);
        const key = await this.save(target, auth, "invite", 600000);
        return json({ ticket: id + "." + key });
      }
      if (!record || record.until <= Date.now()) return fail(410);
      let value;
      try {
        const bytes = await crypto.subtle.decrypt(
          { name: "AES-GCM", iv: record.iv },
          await aes(secret),
          record.ciphertext,
        );
        value = JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        return fail(403);
      }
      if (value.server !== target.server || value.topic !== target.topic)
        return fail(403);
      if (action === "claim") {
        if (value.phase !== "invite") return fail(410);
        const key = await this.save(
          target,
          value.auth,
          "session",
          12 * 3600000,
        );
        return json({ session: id + "." + key });
      }
      if (value.phase !== "session") return fail(403);
      if (action === "close") {
        await this.state.storage.deleteAll();
        return json({ success: true });
      }
      return value.auth;
    });
    return typeof result === "string"
      ? route(target, action, result, payload, this.env)
      : result;
  }
}

async function subscription(request, topic, remove) {
  if (
    !request.headers.get("content-type")?.startsWith("application/json") ||
    !(
      Number(request.headers.get("content-length")) > 0 &&
      Number(request.headers.get("content-length")) <= 4096
    )
  )
    return null;
  const { endpoint, auth, p256dh, topics } = await request.json();
  const url = new URL(endpoint);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !/^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|updates\.push\.services\.mozilla\.com)$/.test(
      url.hostname,
    ) ||
    typeof auth !== "string" ||
    !auth
  )
    return null;
  if (remove) return { endpoint, auth };
  if (
    !Array.isArray(topics) ||
    topics.length !== 1 ||
    topics[0] !== topic ||
    typeof p256dh !== "string" ||
    !p256dh
  )
    return null;
  return { endpoint, auth, p256dh, topics: [topic] };
}

async function api(request, url, env) {
  const [, , host, topic, action, ...extra] = url.pathname.split("/");
  const target = destination("https://" + host, topic);
  if (!target || extra.length || url.search) return fail(400);
  const method = request.method;
  const origin = request.headers.get("Origin");
  if (
    (origin && origin !== url.origin) ||
    (method !== "GET" && origin !== url.origin)
  )
    return fail(403);
  if (
    (method === "GET" && !["config", "auth", "json"].includes(action)) ||
    (method === "POST" &&
      !["invite", "claim", "subscribe", "close"].includes(action)) ||
    (method === "DELETE" && action !== "remove") ||
    !["GET", "POST", "DELETE"].includes(method)
  )
    return fail(405);
  if (action === "config") return ntfy(target, action);
  let payload;
  if (action === "subscribe" || action === "remove") {
    try {
      payload = await subscription(request, topic, action === "remove");
    } catch {
      return fail(400);
    }
    if (!payload) return fail(400);
    if (action === "remove") return route(target, action, null, payload, env);
    if (/^framey-test-/i.test(topic)) return fail(403);
  }
  const auth = request.headers.get("Authorization") || "";
  const match = tokenPattern.exec(auth);
  let id, secret;
  if (match) {
    if (action === "invite") return fail(403);
    [, id, secret] = match;
  } else {
    if (
      !/^Basic [A-Za-z0-9+/]{2,2048}={0,2}$/.test(auth) ||
      ["claim", "close"].includes(action)
    )
      return fail(401);
    if (action !== "invite") return route(target, action, auth, payload, env);
    const access = await ntfy(target, "auth", auth);
    if (!access.ok) return access;
    id = encode(random(16));
  }
  const obj = env.INVITES.get(env.INVITES.idFromName(id));
  return obj.fetch("https://invite.internal/", {
    method: "POST",
    body: JSON.stringify({
      target,
      action,
      id,
      secret,
      payload,
      auth: match ? undefined : auth,
    }),
  });
}

function pageError(status) {
  return new Response(
    "[ERRO] Página indisponível. Confira a conexão e tente novamente.",
    {
      status,
      headers: {
        ...headers,
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, no-transform",
      },
    },
  );
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const page = url.pathname === "/" || url.pathname === "/offline.html";
    try {
      if (url.origin === protectedOrigin)
        return await protectedReader(request, url, env, headers);
      if (url.pathname.startsWith("/api/")) return await api(request, url, env);
      if (!["GET", "HEAD"].includes(request.method)) return fail(405);
      if (
        !/^\/(?:app\.js|policy\.js|decoder\.js|install\.js|invitations\.js|sw\.js|style\.css|offline\.html|app\.webmanifest|icon\.svg|icon-(?:180|192|512)\.png)?$/.test(
          url.pathname,
        )
      )
        return fail(404);
      // Workers Static Assets canonicalizes /offline.html to /offline.
      // Keep the public cache key stable without following any redirects.
      const assetPath =
        url.pathname === "/offline.html" ? "/offline" : url.pathname;
      const asset = await env.ASSETS.fetch(
        new Request(url.origin + assetPath, { redirect: "manual" }),
      );
      if (asset.status >= 300 && asset.status < 400)
        return page ? pageError(502) : fail(502);
      if (!asset.ok) return page ? pageError(asset.status) : fail(404);
      let body = asset.body;
      if (url.pathname === "/app.webmanifest") {
        const manifest = await asset.json();
        const params = url.searchParams;
        const target = destination(params.get("server"), params.get("topic"));
        if (target) manifest.start_url = "./?" + new URLSearchParams(target);
        body = JSON.stringify(manifest);
      }
      return new Response(request.method === "HEAD" ? null : body, {
        headers: {
          ...headers,
          ...((page || url.pathname.endsWith(".js")) && {
            "Cache-Control": "no-store, no-transform",
          }),
          "Content-Type":
            url.pathname === "/app.webmanifest"
              ? "application/manifest+json"
              : asset.headers.get("content-type"),
        },
      });
    } catch {
      return page ? pageError(502) : fail(502);
    }
  },
};
