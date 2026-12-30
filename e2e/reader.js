import { WorkerEntrypoint } from "cloudflare:workers";

// Local service only. Exercise the real binding and RPC boundary.
export class Reader extends WorkerEntrypoint {
  fetch(request) {
    const url = new URL(request.url);
    if (url.pathname !== "/reader.json")
      return new Response(null, { status: 404 });
    return Response.json({
      origin: url.origin,
      rpId: url.hostname,
      storage: "test",
    });
  }
  enrollment(origin, token) {
    return token === "test"
      ? { status: 200, body: { origin } }
      : { status: 401 };
  }
  async connectApp(request, identity) {
    const { code } = await request.json();
    return Response.json({
      code,
      origin: identity.origin,
      hasSession: request.headers.has("X-Private-Session"),
    });
  }
}
