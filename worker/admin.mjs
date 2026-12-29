/* global indexedDB,window,document,location,navigator,crypto,fetch,Notification,matchMedia */
import { bindScanner } from "./scanner.mjs";
import {
  authorize,
  base64,
  bytes,
  deviceKeys,
  display,
  openEnvelope,
} from "./keys.mjs";
import { bindInstall } from "../src/frontend/public/push/install.js";

const el = (id) => document.getElementById(id);
const screen = display(el("message"), el("inbox"), window);
const say = (message, error = false) => {
  el("feedback").textContent = message;
  el("feedback").classList.toggle("error", error);
};
let device,
  busy = false,
  registration,
  expiry;
const supported =
  typeof window.PublicKeyCredential !== "undefined" && window.isSecureContext;
const codePattern = /^[A-Za-z0-9_-]{32}$/;

// The only persistent record is the non-exportable CryptoKey and public ID.
function store(mode, value) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("framey-admin", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("local");
    request.onerror = () => reject(Error());
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction(
        "local",
        mode === "load" ? "readonly" : "readwrite",
      );
      const object = tx.objectStore("local");
      const result =
        mode === "load"
          ? object.get("device")
          : mode === "add"
            ? object.add(value, "device")
            : object.clear();
      tx.oncomplete = () => resolve(result.result);
      tx.onabort = () => reject(Error());
      db.close();
    };
  });
}
async function api(action, params) {
  const res = await fetch("/vault/" + action, {
    method: "POST",
    credentials: "omit",
    mode: "same-origin",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "origin",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
    signal: window.AbortSignal.timeout(16000),
  });
  if (!res.ok) throw Error();
  return res.json();
}
function render() {
  el("pairing").hidden = !!device;
  el("settings").hidden = el("reader").hidden = !device;
  el("device").textContent = device?.id || "";
}
function protect() {
  screen.hide();
  el("code").value = "";
}
async function dismiss() {
  try {
    const list = await registration?.getNotifications?.();
    list?.forEach((item) => item.close());
  } catch {
    /* Some iOS versions do not expose getNotifications. */
  }
}
function run(id, fn, hint) {
  el(id).onclick = async () => {
    if (busy) return;
    busy = true;
    screen.hide();
    el(id).disabled = true;
    say(
      "[LOG] Operação em curso. Confirme sua identidade se solicitado e aguarde.",
    );
    try {
      await fn();
    } catch {
      say("[ERRO] Operação não confirmada. " + hint, true);
    } finally {
      busy = false;
      el(id).disabled = false;
    }
  };
}
function checkVisible() {
  if (document.hidden) throw Error();
}
run(
  "pair",
  async () => {
    const code = el("code").value.trim();
    el("code").value = "";
    if (!codePattern.test(code) || device) throw Error();
    const { publicKey, privateKey } = await deviceKeys();
    const spki = base64(await crypto.subtle.exportKey("spki", publicKey));
    const result = await authorize(
      api,
      navigator.credentials,
      "pair",
      privateKey,
      { code, spki },
      checkVisible,
    );
    await store("add", { id: result.device, key: privateKey });
    device = await store("load");
    render();
    say(
      "[LOG] Chave criada. Confira o identificador abaixo e use ~/framey-admin approve ID no terminal privado em até cinco minutos.",
    );
  },
  "Confira a conexão e a chave de acesso. Solicite outro convite pelo terminal privado e repita em 60 segundos.",
);

async function operation(action, params = {}) {
  let version;
  const result = await authorize(
    api,
    navigator.credentials,
    action,
    device.key,
    { device: device.id, ...params },
    () => {
      checkVisible();
      version = screen.version();
    },
  );
  if (action === "read") {
    checkVisible();
    if (result.envelope) {
      const text = await openEnvelope(device.key, result.envelope);
      checkVisible();
      screen.show(text, version);
      say(
        "[LOG] Entrega aberta. Guarde o conteúdo no cofre e toque em Apagar agora.",
      );
    } else
      say(
        "[LOG] Nenhuma entrega disponível. Confira o envio no terminal e solicite outra se o prazo expirou.",
      );
    await dismiss();
  } else if (result.ok !== true) throw Error();
}
run(
  "read",
  () => operation("read"),
  "Confira a aprovação e a conexão. Se o resgate já foi consumido, solicite outro no terminal privado.",
);

run(
  "subscribe",
  async () => {
    if (
      !registration?.pushManager ||
      !window.Notification ||
      (await Notification.requestPermission()) !== "granted"
    )
      throw Error();
    const { key } = await api("config", {});
    const manager = registration.pushManager;
    const prior = await manager.getSubscription();
    const vapid = bytes(key);
    if (prior && base64(prior.options.applicationServerKey) !== base64(vapid))
      throw Error();
    const sub =
      prior ||
      (await manager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: vapid,
      }));
    try {
      const { endpoint, keys } = sub.toJSON();
      await operation("subscribe", {
        subscription: { endpoint, auth: keys.auth, p256dh: keys.p256dh },
      });
    } catch {
      if (!prior) await sub.unsubscribe();
      throw Error();
    }
    say(
      "[LOG] Avisos ativados para segurança e recuperação. Renove em até sete dias.",
    );
  },
  "Verifique a aprovação e a permissão de notificações no app instalado. Desative os avisos antigos antes de tentar novamente.",
);
run(
  "unsubscribe",
  async () => {
    await operation("unsubscribe");
    const push = await registration?.pushManager?.getSubscription();
    if (push) await push.unsubscribe();
    await dismiss();
    say(
      "[LOG] Avisos desativados. Use o botão de leitura para consultar entregas.",
    );
  },
  "Confira a conexão e tente novamente ou revogue o aparelho pelo terminal.",
);
run(
  "forget",
  async () => {
    if (
      !window.confirm(
        "[AVISO] A chave local será apagada. Revogue primeiro o identificador pelo terminal. Confirme para continuar.",
      )
    ) {
      say("[LOG] Chave mantida. Revogue o aparelho antes de removê-la.");
      return;
    }
    const push = await registration?.pushManager?.getSubscription();
    if (push) await push.unsubscribe();
    await store("clear");
    await dismiss();
    device = null;
    render();
    say(
      "[LOG] Chave local apagada. Confira a revogação pelo terminal antes de cadastrar outro aparelho.",
    );
  },
  "Revogue o identificador pelo terminal e limpe os dados deste site.",
);
el("clear").onclick = () => {
  screen.hide();
  void dismiss();
  say(
    "[LOG] Conteúdo apagado. Confirme sua identidade para ler outra entrega.",
  );
};
window.addEventListener("pagehide", protect);
window.addEventListener("blur", () => screen.hide());
document.addEventListener("visibilitychange", () => {
  if (document.hidden) protect();
});
function expireCode() {
  window.clearTimeout(expiry);
  expiry = window.setTimeout(protect, 60000);
}
el("code").oninput = expireCode;
bindScanner(document, (value) => {
  if (!codePattern.test(value)) return false;
  if (device || busy) {
    say(
      "[AVISO] Verifique o aparelho já cadastrado e revogue a chave antiga antes de cadastrar outra.",
    );
    return true;
  }
  el("code").value = value;
  expireCode();
  say(
    "[LOG] Convite lido. Toque em Criar chave de acesso antes do vencimento.",
  );
  return true;
});
el("scan").addEventListener("click", protect);
bindInstall(
  window,
  matchMedia("(display-mode: standalone)").matches || navigator.standalone,
  el("install"),
  say,
);
async function start() {
  if (
    location.origin !== "https://notifications.ricardomalnati.workers.dev" ||
    !supported
  )
    throw Error();
  device = await store("load");
  render();
  if ("serviceWorker" in navigator) {
    await navigator.serviceWorker.register("/sw.js", {
      scope: "/",
      updateViaCache: "none",
    });
    registration = await navigator.serviceWorker.ready;
  }
}
start().catch(() =>
  say(
    "[ERRO] Recursos de segurança indisponíveis. Verifique a origem, o armazenamento e o bloqueio de tela ou use o terminal privado.",
    true,
  ),
);
