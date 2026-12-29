import { bindInstall } from "./install.js";
/* global document, location, navigator, localStorage, URL, AbortController, fetch, TextEncoder, TextDecoderStream, btoa, atob, Notification, matchMedia, window, setTimeout, clearTimeout */
const el = (id) => document.getElementById(id);
const url = new URL(location.href);
const hosted = location.pathname === "/";
let server = location.origin,
  invitations,
  profile;
if (hosted && (url.hash || url.search))
  window.history.replaceState(null, "", "/");
const valid = (value) =>
  typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
const storageKey = "notifications.push.last";
const cacheName = "notifications-push-settings-v1";
const settingsKey = new URL("./preferences", url).href;
const installed =
  matchMedia("(display-mode: standalone)").matches || navigator.standalone;
const ios =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let topic,
  registration,
  subscription,
  saved,
  key,
  connection,
  authorization,
  expiry;
const say = (text = "", error = false) => {
  el("feedback").textContent = text;
  el("feedback").classList.toggle("error", error);
};
function destination() {
  const params = url.searchParams;
  if (
    url.hash ||
    [...params.keys()].some((k) => k !== "topic") ||
    params.getAll("topic").length > 1
  )
    return;
  let value = params.get("topic");
  if (value === null) {
    try {
      value = localStorage.getItem(storageKey);
    } catch {
      return;
    }
  }
  if (!valid(value)) return;
  return value;
}
function install() {
  const manifest =
    document.querySelector("link[rel=manifest]") ||
    document.createElement("link");
  manifest.rel = "manifest";
  manifest.href = hosted
    ? "./app.webmanifest" + location.search
    : "./app.webmanifest?topic=" + topic;
  document.head.append(manifest);
  el("ios").hidden = !ios || installed;
}
function clearMessage() {
  clearTimeout(expiry);
  for (const id of ["title", "message", "time"]) el(id).textContent = "";
  el("inbox").hidden = true;
}
function receive(message) {
  if (
    document.hidden ||
    (hosted && invitations.matches(profile.blocked, topic)) ||
    message?.topic !== topic ||
    message.event !== "message"
  )
    return;
  clearMessage();
  el("title").textContent = message.title || topic;
  el("message").textContent = message.message || "";
  el("time").textContent = new Date().toLocaleTimeString("pt-BR");
  el("inbox").hidden = false;
  expiry = setTimeout(clearMessage, 30000);
}
function update() {
  const active = Boolean(subscription);
  const other =
    active &&
    (!saved ||
      (!hosted && saved.topic !== topic) ||
      (saved.server || location.origin) !== server);
  const channels = saved?.topics || [saved?.topic];
  const adding = active && !other && !channels.includes(topic);
  if (hosted && channels.length > 1)
    el("remove").textContent = "Cancelar todos os avisos";
  el("active").hidden = !active;
  el("subscribed").textContent = other
    ? "[AVISO] Já existe uma assinatura neste navegador. Cancele-a antes de ativar os avisos para este tópico."
    : "[LOG] Os avisos estão ativos para " +
      channels.join(", ") +
      ". Para renovar a assinatura, conecte-se e toque em Renovar notificações.";
  el("description").textContent =
    active && !other && !adding
      ? "[LOG] Os avisos estão ativos. Conecte-se para ler ao vivo."
      : "Confira o destino do QR Code e conecte seu dispositivo.";
  el("heading").textContent =
    active && !other && !adding ? "Tópico assinado" : "Assinar tópico";
  el("enable").textContent = adding
    ? "Adicionar tópico aos avisos"
    : active
      ? "Renovar notificações"
      : "Ativar notificações";
  const temporary = hosted && invitations.matches(profile.liveOnly, topic);
  el("push").hidden =
    temporary || other || !registration || !key || (ios && !installed);
  el("capability").textContent = temporary
    ? "[LOG] Teste temporário. Mantenha esta tela aberta para receber o código."
    : ios && !installed
      ? "[AVISO] Adicione à Tela de Início para receber em segundo plano."
      : !key || !registration
        ? "[AVISO] Web Push indisponível. Mantenha esta tela aberta para receber mensagens."
        : other
          ? "[AVISO] Cancele a assinatura anterior para receber estes avisos."
          : "[LOG] Mantenha o app aberto para ler ao vivo ou ative os avisos em segundo plano.";
}
async function setup() {
  if (hosted) {
    if (!window.isSecureContext) {
      el("invalid").hidden = false;
      return;
    }
    const response = await fetch("/reader.json", {
      cache: "no-store",
      credentials: "omit",
      redirect: "error",
    });
    if (!response.ok) throw Error();
    profile = await response.json();
    if (profile.origin !== location.origin) throw Error();
    if (profile.adminOrigin) {
      el("protected-reader").href = profile.adminOrigin;
      el("protected-reader").hidden = false;
    }
    invitations = await import("./invitations.js");
    invitations.start(
      url,
      (host, channel) => {
        topic = channel;
        server = host;
        void reader();
      },
      say,
      ios && !installed,
      profile,
    );
    url.hash = "";
    if (!topic) {
      install();
      if ("serviceWorker" in navigator)
        await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    }
    return;
  }
  topic = destination();
  await reader();
}
async function reader() {
  if (!topic || (!window.isSecureContext && location.protocol !== "https:")) {
    el("invalid").hidden = false;
    el("description").hidden = true;
    return;
  }
  el("server").value = server;
  el("topic").value = topic;
  el("destination").hidden = el("access").hidden = false;
  install();
  el("submit").disabled = false;
  update();
  try {
    if (!("serviceWorker" in navigator)) return;
    await navigator.serviceWorker.register("./sw.js", { scope: "./" });
    const reg = await navigator.serviceWorker.ready;
    if (
      !("PushManager" in window) ||
      !("Notification" in window) ||
      reg.scope !== new URL("./", url).href
    )
      return;
    registration = reg;
    subscription = await reg.pushManager.getSubscription();
    const cache = await window.caches.open(cacheName);
    const data = await cache.match(settingsKey);
    saved = data ? await data.json() : null;
    el("preview").checked = Boolean(
      subscription &&
      saved?.topic === topic &&
      (saved.server || location.origin) === server &&
      saved.preview,
    );
    navigator.serviceWorker.addEventListener("message", (event) => {
      if (connection && (!hosted || event.data?.server === server))
        receive(event.data);
    });
    const config = await request("/v1/config").then((r) => r.json());
    if (config.enable_web_push && config.web_push_public_key) {
      key = Uint8Array.from(
        atob(config.web_push_public_key.replace(/-/g, "+").replace(/_/g, "/")),
        (v) => v.charCodeAt(0),
      );
    }
  } catch {
    key = null;
  } finally {
    update();
  }
}
function request(path, options = {}, target = server, name = topic) {
  if (hosted) {
    const action =
      path === "/v1/webpush"
        ? options.method === "DELETE"
          ? "remove"
          : "subscribe"
        : path.split("/").pop();
    path = "/api/" + new URL(target).host + "/" + name + "/" + action;
  }
  return fetch(path, {
    cache: "no-store",
    credentials: "omit",
    mode: "same-origin",
    redirect: "error",
    referrerPolicy: hosted ? "origin" : "no-referrer",
    ...options,
  });
}
async function confirmed(response) {
  if (
    !response.ok ||
    !/^application\/json/i.test(response.headers.get("content-type") || "")
  )
    return false;
  return (await response.json())?.success === true;
}
function stop() {
  if (authorization?.startsWith("Bearer ")) {
    void request("close", {
      method: "POST",
      keepalive: true,
      headers: { Authorization: authorization },
    }).catch(() => {});
  }
  invitations?.clear();
  connection?.abort();
  connection = authorization = null;
  clearMessage();
  el("password").value = "";
  el("access").hidden = false;
  el("connected").hidden = true;
  el("submit").disabled = false;
  el("submit").textContent = "Conectar ao tópico";
}
function denied(status) {
  stop();
  say(
    [401, 403].includes(status)
      ? "[ERRO] Acesso recusado. Confira a credencial do dispositivo e a permissão de leitura em Meus tópicos."
      : "[ERRO] Leitura indisponível. Confira o servidor e tente novamente.",
    true,
  );
}
async function listen(signal) {
  let delay = 1500;
  while (!signal.aborted) {
    try {
      const response = await request("/" + topic + "/json", {
        signal,
        headers: { Authorization: authorization },
      });
      if (!response.ok) {
        if (!signal.aborted) denied(response.status);
        return;
      }
      const reader = response.body
        .pipeThrough(new TextDecoderStream())
        .getReader();
      let pending = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done || signal.aborted) break;
        pending += value;
        const lines = pending.split("\n");
        pending = lines.pop();
        for (const line of lines) {
          if (!line) continue;
          const data = JSON.parse(line);
          if (data.event === "open") {
            delay = 1500;
            el("stream").textContent =
              "[LOG] Conectado. Aguarde novas mensagens nesta tela.";
          }
          receive(data);
        }
      }
    } catch {
      if (signal.aborted) return;
    }
    if (signal.aborted) return;
    el("stream").textContent =
      "[AVISO] Conexão interrompida. Aguarde a reconexão automática.";
    await new Promise((resolve) => setTimeout(resolve, delay));
    delay = Math.min(30000, delay * 2);
  }
}
el("connect").onsubmit = async (event) => {
  event.preventDefault();
  const user = el("user").value.trim();
  const claiming = invitations?.invited();
  if (connection) return;
  if (!topic || (!claiming && (!user || user.includes(":")))) {
    say(
      "[ERRO] Usuário inválido. Confira o nome da credencial do dispositivo.",
      true,
    );
    return;
  }
  if (!claiming) {
    const bytes = new TextEncoder().encode(user + ":" + el("password").value);
    el("password").value = "";
    authorization = "Basic " + btoa(String.fromCharCode(...bytes));
  }
  connection = new AbortController();
  const signal = connection.signal;
  const timeout = setTimeout(
    () => connection?.signal === signal && connection.abort(),
    15000,
  );
  el("submit").disabled = true;
  el("submit").textContent = "[LOG] Conectando… Aguarde.";
  say();
  try {
    if (claiming) {
      const session = await invitations.claim(request, signal);
      if (signal.aborted) return;
      authorization = session;
    }
    const response = await request("/" + topic + "/auth", {
      signal,
      headers: { Authorization: authorization },
    });
    if (!response.ok) {
      denied(response.status);
      return;
    }
    if (!(await confirmed(response))) throw Error();
    if (signal.aborted) return;
    try {
      if (!hosted) localStorage.setItem(storageKey, topic);
    } catch {
      /* The QR remains usable without storage. */
    }
    el("user").value = "";
    el("access").hidden = true;
    el("connected").hidden = false;
    el("stream").textContent =
      "[LOG] Acesso confirmado. Aguarde a conexão ao tópico.";
    update();
    invitations?.offer(request, authorization, signal, say);
    void listen(signal);
  } catch {
    if (connection?.signal === signal) {
      denied(0);
      if (claiming)
        say(
          "Não foi possível usar o convite. Solicite um novo link ou use sua credencial.",
          true,
        );
    }
  } finally {
    clearTimeout(timeout);
  }
};
async function registerPush() {
  if (!authorization || !registration || !key) return;
  const signal = connection.signal;
  el("enable").disabled = true;
  el("remove").disabled = true;
  const previous = subscription;
  let candidate;
  try {
    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      say(
        "[AVISO] Permita notificações nas configurações para receber avisos em segundo plano.",
        true,
      );
      return;
    }
    candidate =
      previous ||
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key,
      }));
    const { endpoint, keys } = candidate.toJSON();
    const preferences = {
      topic,
      ...(hosted && { server }),
      preview: el("preview").checked,
    };
    const cache = await window.caches.open(cacheName);
    if (signal.aborted) throw Error();
    const r = await request("/v1/webpush", {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: authorization,
      },
      body: JSON.stringify({
        endpoint,
        auth: keys.auth,
        p256dh: keys.p256dh,
        topics: [topic],
      }),
    });
    if (hosted) {
      const result = await r.json();
      if (!r.ok || !result.success || !result.topics?.includes(topic))
        throw Error();
      preferences.topics = result.topics;
    } else if (!(await confirmed(r))) throw Error();
    await cache.put(settingsKey, window.Response.json(preferences));
    subscription = candidate;
    saved = preferences;
    say("[LOG] Notificações ativadas. Confira o próximo aviso no dispositivo.");
  } catch {
    if (candidate && !previous)
      await candidate.unsubscribe().catch(() => false);
    say(
      "[ERRO] Não foi possível ativar os avisos. Confira as permissões e tente novamente.",
      true,
    );
  } finally {
    el("enable").disabled = el("remove").disabled = false;
    update();
  }
}
async function removePush() {
  el("remove").disabled = el("enable").disabled = true;
  try {
    const { endpoint, keys } = subscription.toJSON();
    if (
      !(await subscription.unsubscribe()) &&
      (await registration.pushManager.getSubscription())
    )
      throw Error();
    const previous = saved;
    subscription = saved = null;
    el("preview").checked = false;
    const cache = await window.caches.open(cacheName);
    await cache.delete(settingsKey);
    const r = await request(
      "/v1/webpush",
      {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint, auth: keys.auth }),
      },
      previous?.server,
      previous?.topic,
    );
    if (!(await confirmed(r))) throw Error();
    say(
      "[LOG] Assinatura cancelada. Conecte-se novamente para ativar os avisos.",
    );
  } catch {
    say(
      subscription
        ? "[ERRO] Não foi possível cancelar. Confira a conexão e tente novamente."
        : "[AVISO] Avisos desativados neste dispositivo. O servidor ainda precisa remover a inscrição expirada.",
      true,
    );
  } finally {
    el("remove").disabled = el("enable").disabled = false;
    update();
  }
}
el("enable").onclick = registerPush;
el("remove").onclick = removePush;
el("disconnect").onclick = () => {
  stop();
  say("[LOG] Leitura encerrada. Para voltar, conecte-se novamente.");
};
el("clear").onclick = () => {
  clearMessage();
  if (registration?.getNotifications)
    void registration
      .getNotifications()
      .then((items) =>
        items
          .filter((item) => item.data?.topic === topic)
          .forEach((item) => item.close()),
      )
      .catch(() => {});
};
document.addEventListener("visibilitychange", () => {
  if (document.hidden) clearMessage();
});
window.addEventListener("pagehide", stop);
window.addEventListener("hashchange", () => {
  if (hosted) location.reload();
});
bindInstall(window, installed, el("install"), say);
void setup().catch(() =>
  say("Falha ao iniciar. Confira a conexão e atualize a página.", true),
);
