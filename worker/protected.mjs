/* global Request, Response, fetch */
export const protectedOrigin =
  "https://notifications.ricardomalnati.workers.dev";
const assets = new Map([
  ["/", "/admin"],
  ["/sw.js", "/admin-sw.js"],
  ["/app.webmanifest", "/admin.webmanifest"],
  ...[
    "admin.js",
    "style.css",
    "decoder.js",
    "install.js",
    "icon.svg",
    "icon-180.png",
    "icon-192.png",
    "icon-512.png",
  ].map((name) => ["/" + name, "/" + name]),
]);

export async function protectedReader(request, url, env, policy) {
  const headers = {
    ...policy,
    "Cache-Control": "private, no-store, no-transform",
    "Permissions-Policy":
      "camera=(self), microphone=(), publickey-credentials-get=(self), publickey-credentials-create=(self)",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  const reject = (status) =>
    Response.json(
      {
        error:
          "[ERRO] Acesso indisponível. Confira o dispositivo e tente novamente no leitor protegido.",
      },
      { headers, status },
    );
  if (url.search) return reject(400);
  if (["GET", "HEAD"].includes(request.method)) {
    const path = assets.get(url.pathname);
    if (!path) return reject(404);
    const result = await env.ASSETS.fetch(
      new Request(url.origin + path, { redirect: "manual" }),
    );
    if (!result.ok) return reject(502);
    return new Response(request.method === "HEAD" ? null : result.body, {
      headers: {
        ...headers,
        "Content-Type":
          path === "/admin.webmanifest"
            ? "application/manifest+json"
            : result.headers.get("content-type"),
      },
    });
  }
  if (
    request.method !== "POST" ||
    !/^\/vault\/(pair|read|subscribe|unsubscribe|config|verify)$/.test(
      url.pathname,
    )
  )
    return reject(404);
  if (
    request.headers.get("Origin") !== protectedOrigin ||
    request.headers.get("Content-Type") !== "application/json"
  )
    return reject(403);
  const length = Number(request.headers.get("Content-Length"));
  if (!(length > 0 && length <= 16384)) return reject(413);
  try {
    const body = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body))
      return reject(400);
    const response = await fetch(
      "https://dev.api.framey.aneety.com/sso" + url.pathname,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: protectedOrigin,
        },
        body: JSON.stringify(body),
        redirect: "manual",
        cache: "no-store",
      },
    );
    if (!response.ok) return reject(response.status === 403 ? 403 : 502);
    return Response.json(await response.json(), { headers });
  } catch {
    return reject(502);
  }
}
