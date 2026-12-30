import { expect, it, vi } from "vitest";
import worker from "../src/subscriber.js";

const origin = "https://reader.example.org";
const primary = "https://api.example.org";
const other = "https://second.example.org";
const header = "X-Private-Topic-Server";

function setup() {
  const reader = () => ({
    fetch: vi.fn(async () => Response.json({ origin })),
    enrollment: vi.fn(async () => ({ status: 200, body: { id: "app" } })),
    identity: vi.fn(async () => ({ status: 200, body: { id: "device" } })),
    connectApp: vi.fn(async () => Response.json({ ok: true })),
  });
  const env = {
    TOPIC_ORIGIN: primary,
    READER: reader(),
    READER_SECOND: reader(),
    TOPIC_PROVIDERS: {
      [other]: "READER_SECOND",
      [primary]: "READER_SECOND",
      "https://duplicate.example.org": "READER_SECOND",
      "http://invalid.example.org": "READER_INVALID",
      "https://other.example.org": "ASSETS",
    },
    READER_INVALID: reader(),
    ASSETS: { fetch: vi.fn() },
  };
  const call = (path, headers = {}) =>
    worker.fetch(
      new Request(
        origin + path,
        path.startsWith("/vault/")
          ? {
              method: "POST",
              headers: {
                Origin: origin,
                "X-Private-Session": "session",
                "X-Private-Device": "device",
                "Content-Type": "application/json",
                ...headers,
              },
              body: '{"code":"example"}',
            }
          : { headers },
      ),
      env,
    );
  return { env, call };
}

it("anuncia somente os bindings autorizados e preserva o Reader padrão", async () => {
  const { env, call } = setup();
  const response = await call("/reader.json");
  expect(response.headers.get(header)).toBe(primary);
  expect(response.headers.get(header + "s")).toBe([primary, other].join(","));
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(env.READER.fetch).toHaveBeenCalledOnce();
  expect(env.READER_SECOND.fetch).not.toHaveBeenCalled();
});

it("encaminha a sessão de leitura só ao destino selecionado", async () => {
  const { env, call } = setup();
  const res = await call("/vault/read", { [header]: other });
  expect(res.status).toBe(200);
  const [req] = env.READER_SECOND.fetch.mock.calls[0];
  expect(req.headers.get("X-Private-Session")).toBe("session");
  expect(env.READER.fetch).not.toHaveBeenCalled();
});

it.each(["enroll", "connect"])(
  "isola a sessão na operação %s",
  async (action) => {
    const { env, call } = setup();
    const res = await call("/vault/" + action, {
      [header]: other,
      "X-Private-Source": primary,
      Cookie: "private=1",
    });
    expect(res.status).toBe(200);
    const [req, grant] = env.READER_SECOND.connectApp.mock.calls[0];
    expect(grant.id).toBe(action === "enroll" ? "app" : "device");
    expect(await req.json()).toEqual({ code: "example" });
    expect([...req.headers.keys()]).toEqual(["content-type", "origin"]);
    expect(env.READER_SECOND.fetch).not.toHaveBeenCalled();
  },
);

it.each([
  ["/vault/connect", { "X-Private-Source": primary }],
  ["/vault/connect", { "X-Private-Source": "https://unknown.example.org" }],
  ["/vault/enroll", { Origin: other }],
  ["/vault/read", { [header]: "https://unknown.example.org" }],
  ["/vault/read", { [header]: "https://duplicate.example.org" }],
  ["/vault/read", { [header]: "https://other.example.org" }],
  ["/vault/read?extra=1", {}],
])("recusa %s com %o sem tentar outro serviço", async (path, headers) => {
  const { env, call } = setup();
  const res = await call(path, headers);
  expect([400, 403]).toContain(res.status);
  expect(env.ASSETS.fetch).not.toHaveBeenCalled();
  for (const service of [env.READER, env.READER_SECOND]) {
    for (const method of Object.values(service))
      expect(method).not.toHaveBeenCalled();
  }
});

it.each(["", "http://api.example.org", primary + "/", primary + "?q"])(
  "bloqueia a API com TOPIC_ORIGIN inválido %s",
  async (value) => {
    const { env, call } = setup();
    env.TOPIC_ORIGIN = value;
    expect((await call("/reader.json")).status).toBe(503);
    expect(env.READER.fetch).not.toHaveBeenCalled();
  },
);

it("preserva a recusa do Reader e interrompe o vínculo", async () => {
  const { env, call } = setup();
  env.READER.enrollment.mockResolvedValueOnce({ status: 401 });
  expect((await call("/vault/enroll")).status).toBe(401);
  expect(env.READER.connectApp).not.toHaveBeenCalled();
});

it("não revela erros do serviço nem usa o padrão como substituto", async () => {
  const { env, call } = setup();
  env.READER_SECOND.fetch.mockRejectedValueOnce(new Error("internal"));
  const res = await call("/vault/read", { [header]: other });
  expect(res.status).toBe(503);
  expect(await res.text()).not.toContain("internal");
  expect(env.READER.fetch).not.toHaveBeenCalled();
});
