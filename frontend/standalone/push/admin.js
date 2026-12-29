// The stored expiry belongs to this delivery, even after a topic policy change.
function deliveryLabel({ created, expires, once }) {
  const seconds = expires - created;
  if (
    !Number.isSafeInteger(expires) ||
    !Number.isSafeInteger(created) ||
    seconds <= 0
  )
    return once ? "Leitura única" : "Permite releitura";
  const duration =
    seconds % 3600 === 0
      ? seconds / 3600 + " h"
      : seconds > 60 && seconds % 60 === 0
        ? seconds / 60 + " min"
        : seconds + " s";
  return (once ? "Leitura única · " : "Disponível por ") + duration;
}

function renderDeliveries(e, provider, o, n) {
  let i = e.ownerDocument,
    r,
    u = new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  return (p = [], h = []) => {
    let T = JSON.stringify([p, h]);
    if (r === T) return;
    let f = new Map(p.map((m) => [m, []]));
    for (let m of h) f.get(m.topic)?.push(m);
    let y = i.createDocumentFragment(),
      S = 0;
    for (let m of f.values())
      (m.sort((w, c) => c.created - w.created), (S += m.length));
    let g = [...f].sort(
      ([, m], [, w]) => (w[0]?.created ?? 0) - (m[0]?.created ?? 0),
    );
    for (let [m, w] of g) {
      let c = i.createElement("section"),
        v = i.createElement("h3");
      v.textContent = m;
      let b = i.createElement("span");
      ((b.textContent = String(w.length)), v.append(b), c.append(v));
      let H = i.createElement("ul");
      for (let k of w) {
        let L = o.content.firstElementChild.cloneNode(!0),
          q = L.querySelector("button"),
          O = L.querySelector("time"),
          M = new Date(k.created * 1e3);
        ((O.dateTime = M.toISOString()), (O.textContent = u.format(M)));
        let U = deliveryLabel(k);
        ((L.querySelector("small").textContent = U),
          q.setAttribute(
            "aria-label",
            ["Abrir mensagem", m, O.textContent, U, provider.address].join(
              ", ",
            ),
          ),
          (q.onclick = () => n(q, k.id)),
          H.append(L));
      }
      (w.length && c.append(H), y.append(c));
    }
    provider.count = S;
    provider.hasTopics = f.size > 0;
    e.replaceChildren(y);
    r = T;
  };
}
function de(e, t, o = () => import("./decoder.js")) {
  let n = e.defaultView,
    i = (c) => e.getElementById(c),
    r = i("scan"),
    u = i("cancel-scan"),
    p = i("camera"),
    h = i("scan-status"),
    T = i("scan-panel");
  let f;
  function y(c, v) {
    ((T.hidden = !c),
      (e.querySelector("main").inert = c),
      (e.querySelector("header").inert = c),
      (i("providers-tab").disabled = i("topics-tab").disabled = c),
      (h.textContent = v),
      r.setAttribute("aria-expanded", String(c)),
      r.setAttribute("aria-label", c ? "Fechar c\xE2mera" : "Ler QR Code"),
      (r.title = r.getAttribute("aria-label")),
      (u.textContent = f ? "Cancelar leitura" : "Voltar ao app"),
      c ? u.focus({ preventScroll: !0 }) : r.focus({ preventScroll: !0 }));
  }
  let S = (c) => c?.getTracks().forEach((v) => v.stop());
  function g(c, v = !0) {
    if (!f) return;
    let b = f;
    ((f = null),
      n.clearTimeout(b.timer),
      n.clearTimeout(b.timeout),
      S(p.srcObject),
      (p.srcObject = null),
      (p.hidden = !0),
      y(v && !!c, c));
  }
  function m() {
    f
      ? g("ℹ️ Leitura encerrada. Toque em Ler QR Code para recome\xE7ar.", !1)
      : T.hidden || y(!1, "");
  }
  ((u.onclick = m),
    n.addEventListener("pagehide", m),
    e.addEventListener("visibilitychange", () => {
      e.hidden && m();
    }));
  let w =
    "[ERRO] C\xE2mera ou leitor indispon\xEDvel. Feche outros apps de c\xE2mera e tente novamente ou digite ou cole o c\xF3digo.";
  r.onclick = async () => {
    if (!T.hidden) return m();
    let c = n.navigator.mediaDevices;
    if (!c?.getUserMedia) {
      y(
        !0,
        "[AVISO] C\xE2mera indispon\xEDvel neste navegador. Abra o app em HTTPS no Safari ou Chrome ou digite ou cole o c\xF3digo.",
      );
      return;
    }
    let v = {};
    ((f = v),
      y(
        !0,
        "ℹ️ Aguardando a c\xE2mera. Permita o acesso para ler o QR Code. O v\xEDdeo fica no dispositivo.",
      ),
      (v.timeout = n.setTimeout(
        () =>
          g(
            "[AVISO] Tempo de leitura esgotado. Toque em Ler QR Code para tentar de novo ou digite ou cole o c\xF3digo.",
          ),
        6e4,
      )));
    try {
      let q = function () {
          if (v === f)
            try {
              let { videoWidth: O, videoHeight: M } = p;
              if (O && M) {
                let U = Math.min(1, 960 / Math.max(O, M)),
                  G = Math.round(O * U),
                  z = Math.round(M * U);
                (k.width !== G && (k.width = G),
                  k.height !== z && (k.height = z),
                  L.drawImage(p, 0, 0, G, z));
                let Se = L.getImageData(0, 0, G, z),
                  se = H(Se.data, G, z);
                if (se) {
                  (g(""),
                    t(se.data) ||
                      y(
                        !0,
                        "[ERRO] QR Code inv\xE1lido. Confira o c\xF3digo e tente novamente.",
                      ));
                  return;
                }
              }
              v.timer = n.setTimeout(q, 200);
            } catch {
              g(w);
            }
        },
        b = await c.getUserMedia({
          video: { facingMode: { ideal: "environment" } },
          audio: !1,
        });
      if (v !== f) return S(b);
      p.srcObject = b;
      for (let O of b.getTracks())
        O.addEventListener(
          "ended",
          () => {
            f === v &&
              g(
                "[AVISO] C\xE2mera interrompida. Toque em Ler QR Code para tentar de novo ou digite ou cole o c\xF3digo.",
              );
          },
          { once: !0 },
        );
      p.hidden = !1;
      let [{ default: H }] = await Promise.all([o(), p.play()]);
      if (v !== f) return;
      h.textContent = "ℹ️ C\xE2mera ativa. Enquadre o QR Code completo.";
      let k = e.createElement("canvas"),
        L = k.getContext("2d", { willReadFrequently: !0 });
      v.timer = n.setTimeout(q, 200);
    } catch (b) {
      v === f &&
        g(
          b?.name === "NotAllowedError"
            ? "[AVISO] Acesso \xE0 c\xE2mera negado. Autorize a c\xE2mera nas configura\xE7\xF5es do site ou digite ou cole o c\xF3digo."
            : w,
        );
    }
  };
}
var J = crypto.subtle,
  j = (e) => btoa(String.fromCharCode(...new Uint8Array(e))),
  V = (e) =>
    Uint8Array.from(atob(e.replaceAll("-", "+").replaceAll("_", "/")), (t) =>
      t.charCodeAt(0),
    ),
  le = (e) => j(e).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, ""),
  ue = () =>
    J.generateKey(
      {
        name: "RSA-OAEP",
        modulusLength: 3072,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      !1,
      ["encrypt", "decrypt"],
    ),
  pe = (e, t) => J.decrypt({ name: "RSA-OAEP" }, e, V(t));
async function B(e, t) {
  let o = await pe(e, t.wrapped),
    n = await J.importKey("raw", o, "AES-GCM", !1, ["decrypt"]);
  return (
    new Uint8Array(o).fill(0),
    new TextDecoder("utf-8", { fatal: !0 }).decode(
      await J.decrypt({ name: "AES-GCM", iv: V(t.iv) }, n, V(t.ciphertext)),
    )
  );
}
function fe(e, t, o, n = () => {}) {
  let i = 0,
    r;
  function u() {
    (i++, o.clearTimeout(r), (e.textContent = ""), (t.hidden = !0), n());
  }
  return {
    hide: u,
    version: () => i,
    show(p, h) {
      if (i !== h || !p) throw Error();
      ((e.textContent = p), (t.hidden = !1), (r = o.setTimeout(u, 3e4)));
    },
  };
}
function Ee(e) {
  let t = {};
  for (let o of [
    "clientDataJSON",
    "attestationObject",
    "signature",
    "authenticatorData",
    "userHandle",
  ]) {
    let n = e.response[o];
    n && (t[o] = le(n));
  }
  return { id: e.id, rawId: le(e.rawId), type: e.type, response: t };
}
async function ee(e, t, o, n, i, r, u) {
  let { id: p, options: h, sealed: T } = await e(o, i);
  if (u && (o === "pair" ? h.rp?.id : h.rpId) !== u) throw Error();
  h.challenge = await pe(n, T);
  let f = o === "pair";
  if (f) h.user.id = V(h.user.id);
  else for (let g of h.allowCredentials) g.id = V(g.id);
  let y = await t[f ? "create" : "get"]({ publicKey: h });
  r();
  let S = await e("verify", { id: p, response: Ee(y) });
  if (f) {
    let g = new TextEncoder().encode(j(y.rawId) + "." + i.spki),
      m = await J.digest("SHA-256", g),
      w = Array.from(new Uint8Array(m, 0, 16), (c) =>
        c.toString(16).padStart(2, "0"),
      ).join("");
    if (S.device !== w) throw Error();
  }
  return S;
}
function me(e, t, o, n) {
  if (t) return;
  function i() {
    ((o.hidden = !0), (o.onclick = null));
  }
  (e.addEventListener("appinstalled", () => {
    ((t = !0),
      i(),
      n(
        "ℹ️ Aplicativo instalado. Abra o app pelo \xEDcone para conectar o t\xF3pico.",
      ));
  }),
    e.addEventListener("beforeinstallprompt", (r) => {
      t ||
        typeof r.prompt != "function" ||
        ((o.hidden = !1),
        (o.onclick = async () => {
          i();
          try {
            let u = await r.prompt();
            !t &&
              u?.outcome === "dismissed" &&
              n(
                "[AVISO] Instala\xE7\xE3o cancelada. Use o menu do navegador para tentar de novo.",
              );
          } catch {
            t ||
              n(
                "[AVISO] Di\xE1logo indispon\xEDvel. Use o menu do navegador para instalar o app.",
              );
          }
        }));
    }));
}
var a = (e) => document.getElementById(e),
  P,
  C = fe(a("message"), a("inbox"), window, () => {
    ((P = null),
      (a("message-provider").textContent = ""),
      a("copy-result") && (a("copy-result").textContent = ""));
  }),
  l = (message, error = false, section = null) => {
    temporaryNotice = false;
    feedbackPage = section;
    const feedback = a("feedback");
    feedback.textContent = message;
    feedback.classList.toggle("error", error);
    feedback.hidden = !!section && section !== page;
  },
  W,
  D = !1,
  K = !1,
  d,
  primary,
  selected,
  A = !1,
  R,
  ve,
  Ae = typeof window.PublicKeyCredential < "u" && window.isSecureContext,
  he = /^[A-Za-z0-9_-]{32}$/;
const serverHeader = "X-Private-Topic-Server";
const providers = new Map();

// Keep the original keys for existing installations. Additional origins each
// have an independent registration and a non-exportable device key.
function storage(provider, operation, value) {
  const suffix = provider === primary ? "" : ":" + provider.address;
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(d.storage, 1);
    request.onupgradeneeded = () => request.result.createObjectStore("local");
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      try {
        const mode = operation === "load" ? "readonly" : "readwrite";
        const transaction = db.transaction("local", mode);
        const store = transaction.objectStore("local");
        let result;
        if (operation === "load") result = store.get(value + suffix);
        else if (operation === "server")
          result = store.put(provider.address, "server" + suffix);
        else if (operation === "add")
          result = store.add(value, "device" + suffix);
        else if (operation === "remove") {
          store.delete("server" + suffix);
          result = store.delete("device" + suffix);
        } else throw Error();
        transaction.oncomplete = () => resolve(result.result);
        transaction.onabort = () => reject(transaction.error);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}
async function request(provider, action, payload) {
  const response = await fetch("/vault/" + action, {
    method: "POST",
    credentials: "omit",
    mode: "same-origin",
    cache: "no-store",
    redirect: "error",
    referrerPolicy: "origin",
    headers: {
      "Content-Type": "application/json",
      ...(provider.registered ? { [serverHeader]: provider.address } : {}),
    },
    body: JSON.stringify(payload),
    signal: window.AbortSignal.timeout(16e3),
  });
  if (!response.ok) throw Error();
  return response.json();
}
let page, feedbackPage, temporaryNotice;

function showTemporaryNotice(message) {
  l(message, false, page);
  temporaryNotice = true;
}

let navigationVersion = 0;

function createProvider(address) {
  const provider = { address, approved: false, count: 0 };
  provider.api = (action, body) => request(provider, action, body);
  providers.set(address, provider);
  return provider;
}

function addGroup(provider) {
  const group = document.createElement("article");
  group.dataset.provider = provider.address;
  const heading = document.createElement("h2");
  heading.textContent = provider.address;
  const note = document.createElement("p");
  const rows = document.createElement("div");
  group.append(heading, note, rows);
  a("deliveries").append(group);
  provider.group = group;
  provider.note = note;
  provider.render = renderDeliveries(
    rows,
    provider,
    a("message-row"),
    (button, id) => ye(button, () => Y("read", { id }, provider), be),
  );
}

function registered() {
  return [...providers.values()].filter(
    (provider) => provider.registered || provider.device,
  );
}

function selectProvider(provider) {
  if (A) return;
  if (selected !== provider) {
    ae();
    selected = provider;
  }
  showPage("providers", page !== "providers");
  if (!provider.device) serverNotice();
  else if (provider.failed)
    l(
      "Confira a conexão. A consulta será repetida automaticamente.",
      true,
      "providers",
    );
  else if (provider.missing)
    l(
      "Vínculo ausente. Remova a chave local antes de repetir o pareamento.",
      true,
      "providers",
    );
  else if (!provider.approved)
    l(
      "Aguarde a confirmação e confira o identificador no terminal deste servidor.",
      false,
      "providers",
    );
  else
    l(
      "Servidor já vinculado. Consulte as mensagens em Topics.",
      false,
      "providers",
    );
}

function renderProvider() {
  const list = a("provider-list");
  list.replaceChildren();
  for (const provider of registered()) {
    const row = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = provider.address;
    button.setAttribute("aria-pressed", String(provider === selected));
    button.onclick = () => selectProvider(provider);
    row.append(button);
    list.append(row);
    if (!provider.group) addGroup(provider);
  }
  a("provider-empty").hidden = !!list.children.length;
}

function showPage(name, focus = true) {
  if (page !== name) {
    navigationVersion++;
    ae();
  }
  page = name;
  a("feedback").hidden = !!feedbackPage && feedbackPage !== page;
  for (const id of ["providers", "topics"]) {
    const tab = a(id + "-tab");
    a(id).hidden = id !== page;
    if (id === page) tab.setAttribute("aria-current", "page");
    else tab.removeAttribute("aria-current");
  }
  a("page-title").textContent = page === "providers" ? "Providers" : "Topics";
  a("page-description").textContent =
    page === "providers"
      ? "Leia o QR Code de um servidor para adicioná-lo. Toque no endereço para gerenciar o vínculo."
      : "Cada leitura exige sua chave de acesso. O conteúdo desaparece ao sair ou após 30 segundos.";
  renderProvider();
  renderState();
  if (focus) {
    a("page-title").focus({ preventScroll: true });
    document.documentElement.scrollTop = 0;
  }
}

for (const name of ["providers", "topics"]) {
  a(name + "-tab").onclick = () => showPage(name);
}

function renderState() {
  const onProviders = page === "providers";
  const all = registered();
  const ready = all.filter((provider) => provider.approved);
  const total = ready.reduce((count, p) => count + p.count, 0);
  a("message-count").textContent = !ready.some((p) => p.hasTopics)
    ? "Nenhum tópico disponível. Nenhuma mensagem na caixa. Confira o cadastro com o administrador."
    : total === 0
      ? "Nenhuma mensagem disponível"
      : total === 1
        ? "1 mensagem"
        : total + " mensagens";
  a("pairing").hidden = !onProviders || !!selected.device;
  a("pair-provider").textContent = selected.address;
  a("pair-provider").hidden = !selected.registered;
  a("reader").hidden = !ready.length;
  a("topics-note").hidden = !!ready.length;
  a("topics-note").textContent = !all.some((p) => p.device)
    ? "Vincule o aparelho em Providers para consultar os tópicos."
    : "Os tópicos aparecem após a confirmação do vínculo pelo servidor. Confira cada servidor em Providers.";
  a("settings").hidden = onProviders || !primary.approved;
  a("identity").hidden =
    !selected.device || (!onProviders && selected.approved);
  a("identity-provider").textContent = selected.address;
  a("approval-hint").hidden = selected.approved || !selected.confirmed;
  a("device").textContent =
    selected.device && selected.confirmed
      ? selected.device.id.match(/.{4}/g).join(" ")
      : "";
  for (const provider of all) {
    provider.note.textContent = !provider.device
      ? "Selecione este servidor em Providers e vincule o aparelho."
      : provider.failed
        ? "Confira a conexão. A consulta será repetida automaticamente."
        : provider.missing
          ? "Vínculo ausente. Confira o aparelho em Providers."
          : !provider.approved
            ? "Aguardando a aprovação do vínculo."
            : !provider.hasTopics
              ? "Nenhum tópico disponível."
              : "";
    provider.note.hidden = !provider.note.textContent;
  }
}

function unavailable(provider) {
  provider.approved = false;
  provider.confirmed = false;
  provider.render();
  if (provider === primary) D = false;
  if (P?.provider === provider) C.hide();
  renderState();
}

async function poll(provider) {
  const device = provider.device;
  if (!device || document.hidden || provider.pending) return;
  const ticket = {};
  provider.pending = ticket;
  const current = () =>
    !document.hidden &&
    provider.pending === ticket &&
    provider.device === device;
  const report = (message, error = false) => {
    if (registered().length === 1 || provider === selected)
      l(message, error, registered().length === 1 ? null : "providers");
  };
  try {
    const result = await provider.api("status", { device: device.id });
    if (!current()) return;
    if (result.missing) {
      provider.missing = true;
      provider.failed = false;
      unavailable(provider);
      report(
        "[AVISO] Vínculo ausente ou vencido. Remova a chave local antes de repetir o pareamento.",
        true,
      );
      return;
    }
    const state = JSON.parse(await B(device.key, result.envelope));
    if (!current()) return;
    provider.missing = false;
    if (typeof state.approved !== "boolean") throw Error();
    if (!state.approved) {
      if (provider.approved || state.proof) unavailable(provider);
      if (state.proof)
        await provider.api("confirm", {
          device: device.id,
          proof: state.proof,
        });
      if (!current()) return;
      provider.failed = false;
      report(
        "🔑 Chave persistida. Confira os oito grupos e aprove no terminal em até cinco minutos.",
      );
    } else {
      const { topics = [], items = [] } = state;
      if (
        !Array.isArray(topics) ||
        !Array.isArray(items) ||
        topics.some((name) => typeof name !== "string")
      )
        throw Error();
      provider.render(topics, items);
      if (!provider.approved || provider.failed) {
        if (registered().length === 1)
          l(
            "🔐 Toque em uma mensagem e confirme sua identidade para ler.",
            false,
            "topics",
          );
        else if (provider === selected && page === "providers")
          report("Vínculo aprovado. Consulte as mensagens em Topics.");
      }
      provider.approved = true;
      provider.failed = false;
      if (provider === primary) void re();
    }
    provider.confirmed = true;
    renderState();
  } catch {
    if (!current()) return;
    const firstFailure = !provider.failed;
    provider.failed = true;
    unavailable(provider);
    if (firstFailure)
      report(
        "[AVISO] Caixa indisponível. Confira a conexão e aguarde a atualização. A chave foi mantida.",
        true,
      );
  } finally {
    if (provider.pending === ticket) provider.pending = null;
  }
}

function refresh(provider) {
  provider.pending = null;
  void poll(provider);
}
function ge() {
  window.clearInterval(W);
  W = null;
  for (const provider of providers.values()) provider.pending = null;
}
function ne() {
  if (
    !page ||
    !d?.rpId ||
    document.hidden ||
    W ||
    !registered().some((p) => p.device)
  )
    return;
  const update = () => {
    for (const provider of registered()) void poll(provider);
  };
  W = window.setInterval(update, 5000);
  update();
}
function we() {
  (ae(), ge(), document.removeEventListener("click", ie), !K && !A && (D = !1));
}
function ae() {
  C.hide();
  a("code").value = "";
  if (temporaryNotice) l("");
}
async function X() {
  try {
    (await R?.getNotifications?.())?.forEach((t) => t.close());
  } catch {}
}
function Q(e, t, o) {
  let n = a(e);
  n && (n.onclick = () => ye(n, t, o));
}
async function ye(e, t, o) {
  if (A) {
    K &&
      l(
        "\u{1F514} Aguarde a confirma\xE7\xE3o dos avisos e abra a mensagem novamente.",
      );
    return;
  }
  ((A = !0),
    C.hide(),
    (e.disabled = !0),
    l(
      "\u23F3 Opera\xE7\xE3o em curso. Confirme sua identidade se solicitado e aguarde.",
    ));
  try {
    await t();
  } catch {
    l("[ERRO] Opera\xE7\xE3o n\xE3o confirmada. " + o, !0);
  } finally {
    ((A = !1), (e.disabled = !1));
  }
}
function F() {
  if (document.hidden) throw Error();
}
Q(
  "pair",
  async () => {
    const provider = selected;
    const e = a("code").value.trim();
    a("code").value = "";
    if (!he.test(e) || provider.device) throw Error();
    let { publicKey: t, privateKey: o } = await ue(),
      n = j(await crypto.subtle.exportKey("spki", t)),
      i = await ee(
        provider.api,
        navigator.credentials,
        "pair",
        o,
        { code: e, spki: n },
        F,
        d.rpId,
      );
    (await storage(provider, "add", { id: i.device, key: o }),
      window.sessionStorage.setItem("new-provider", provider.address),
      window.sessionStorage.setItem("new-device", i.device),
      location.reload());
  },
  "Confira a conex\xE3o e a chave de acesso. Solicite outro c\xF3digo pelo terminal privado e repita em 60 segundos.",
);
async function Y(e, t = {}, provider = primary) {
  const s = provider.device;
  if (!s || !provider.approved) throw Error();
  const startedOn = navigationVersion;
  let o,
    n = await ee(
      provider.api,
      navigator.credentials,
      e,
      s.key,
      { device: s.id, ...t },
      () => {
        F();
        // Do not verify a one-time read after leaving the list during WebAuthn.
        if (
          !provider.approved ||
          provider.device !== s ||
          (e === "read" && startedOn !== navigationVersion)
        )
          throw Error();
        o = C.version();
      },
      d.rpId,
    );
  if (e === "read") {
    if ((F(), n.envelope)) {
      let i = await B(s.key, n.envelope);
      F();
      if (
        d.rpId &&
        (!provider.approved ||
          provider.device !== s ||
          !Number.isSafeInteger(n.expires) ||
          Date.now() >= n.expires * 1000)
      )
        throw Error();
      let r = d.rpId && n.test ? JSON.parse(i) : null;
      (C.show(r ? r.message.replace(/^\[LOG\]/, "\u2705") : i, o),
        d.rpId
          ? ((P = { provider, device: s.id, id: t.id, token: n.deletion }),
            (a("message-provider").textContent = provider.address),
            a("inbox").scrollIntoView({ block: "nearest" }),
            refresh(provider),
            r &&
              (await provider.api("ack", {
                device: s.id,
                id: t.id,
                receipt: r.receipt,
              })),
            C.version() === o &&
              showTemporaryNotice(
                "\u{1F4E9} Entrega aberta. Voc\xEA pode copiar ou excluir a mensagem.",
              ))
          : l(
              "\u{1F4E9} Entrega aberta. Guarde o conte\xFAdo no cofre e toque em Apagar agora.",
            ));
    } else
      l(
        "\u{1F4ED} Nenhuma entrega dispon\xEDvel. Confira o envio no terminal e solicite outra se o prazo expirou.",
      );
    if (provider === primary) await X();
  } else if (n.ok !== !0) throw Error();
}
var be =
  "Confira a aprova\xE7\xE3o e a conex\xE3o. Se o resgate j\xE1 foi consumido, solicite outro no terminal privado.";
Q("read", () => Y("read"), be);
async function Ce() {
  let { key: e } = await primary.api("config", {}),
    t = R.pushManager,
    o = await t.getSubscription(),
    n = V(e);
  if (o && j(o.options.applicationServerKey) !== j(n)) {
    if (!d.rpId || !(await o.unsubscribe())) throw Error();
    o = null;
  }
  let i =
    o || (await t.subscribe({ userVisibleOnly: !0, applicationServerKey: n }));
  try {
    let { endpoint: r, keys: u } = i.toJSON();
    if (d.rpId && (!primary.approved || document.hidden || !primary.device))
      throw Error();
    await Y("subscribe", {
      subscription: { endpoint: r, auth: u.auth, p256dh: u.p256dh },
    });
  } catch {
    throw (o || (await i.unsubscribe()), Error());
  }
}
function N(e) {
  a("push-info").textContent = e;
}
function ie(e) {
  !e.isTrusted ||
    !primary.approved ||
    document.hidden ||
    A ||
    K ||
    (document.removeEventListener("click", ie), (D = !1), re(!0));
}
async function re(e = !1) {
  if (!(
    !d.rpId ||
    !primary.device ||
    !primary.approved ||
    !R ||
    document.hidden ||
    D ||
    K ||
    A
  )) {
    if (((D = !0), !R.pushManager || !window.Notification)) {
      N(
        "\u{1F515} Avisos indispon\xEDveis neste navegador. Voc\xEA pode ler pela caixa.",
      );
      return;
    }
    K = !0;
    try {
      if (
        (N("\u{1F514} Verificando os avisos deste aparelho\u2026"),
        Notification.permission === "default" &&
          (await Notification.requestPermission()),
        Notification.permission !== "granted")
      ) {
        N(
          "\u{1F515} Para receber avisos, permita notifica\xE7\xF5es nas configura\xE7\xF5es do aparelho.",
        );
        return;
      }
      if (A || document.hidden || !primary.approved || !primary.device) {
        D = !1;
        return;
      }
      A = !0;
      try {
        (await Ce(), N("\u{1F514} Avisos ativados neste aparelho."));
      } finally {
        A = !1;
      }
    } catch {
      N(
        "\u{1F515} N\xE3o foi poss\xEDvel confirmar os avisos. Confira as permiss\xF5es e reabra o app. A caixa continua dispon\xEDvel.",
      );
    } finally {
      (!e &&
        Notification.permission === "default" &&
        primary.approved &&
        !document.hidden &&
        document.addEventListener("click", ie),
        (K = !1));
    }
  }
}
Q(
  "subscribe",
  async () => {
    if (
      !R?.pushManager ||
      !window.Notification ||
      (await Notification.requestPermission()) !== "granted"
    )
      throw Error();
    (await Ce(), l("\u{1F514} Avisos ativados. Renove em at\xE9 sete dias."));
  },
  "Verifique a aprova\xE7\xE3o e a permiss\xE3o de notifica\xE7\xF5es no app instalado. Desative os avisos antigos antes de tentar novamente.",
);
Q(
  "unsubscribe",
  async () => {
    await Y("unsubscribe");
    let e = await R?.pushManager?.getSubscription();
    (e && (await e.unsubscribe()),
      await X(),
      l(
        "\u{1F514} Avisos desativados. Use o bot\xE3o de leitura para consultar entregas.",
      ));
  },
  "Confira a conex\xE3o e tente novamente ou revogue o aparelho pelo terminal.",
);
Q(
  "forget",
  async () => {
    if (
      !window.confirm(
        "[AVISO] A chave local de " +
          selected.address +
          " será apagada. Revogue primeiro o identificador no terminal desse servidor. Confirme para continuar.",
      )
    ) {
      l("\u{1F511} Chave mantida. Revogue o aparelho antes de remov\xEA-la.");
      return;
    }
    const provider = selected;
    if (provider === primary) {
      const existing = await R?.pushManager?.getSubscription();
      if (existing) await existing.unsubscribe();
    }
    await storage(provider, "remove");
    provider.pending = null;
    provider.group.remove();
    provider.group = null;
    provider.device = null;
    provider.registered = false;
    provider.approved = false;
    provider.confirmed = false;
    provider.failed = false;
    provider.missing = false;
    if (provider === primary) {
      D = false;
      await X();
    }
    if (!registered().some((p) => p.device)) ge();
    selected = registered()[0] ?? primary;
    showPage("providers");
    l(
      "🔑 Chave local apagada. Confira a revogação pelo terminal antes de cadastrar outro aparelho.",
    );
  },
  "Revogue o identificador pelo terminal e tente remover somente este servidor novamente.",
);
a("copy-message") &&
  (a("copy-message").onclick = async () => {
    let e = P;
    if (!(!e || document.hidden))
      try {
        (await navigator.clipboard.writeText(a("message").textContent),
          P === e &&
            (a("copy-result").textContent = "\u2713 Mensagem copiada."));
      } catch {
        P === e &&
          (a("copy-result").textContent =
            "\u26A0\uFE0F Selecione o texto e use Copiar.");
      }
  });
a("clear").onclick = async () => {
  let e = P;
  C.hide();
  if (e?.provider === primary) void X();
  if (!d.rpId) {
    l(
      "\u{1F9F9} Conte\xFAdo apagado. Confirme sua identidade para ler outra entrega.",
    );
    return;
  }
  if (!e) return;
  let t = C.version();
  try {
    const { provider, ...payload } = e;
    if (
      e.token !== null &&
      (!e.token || (await provider.api("delete", payload)).ok !== true)
    )
      throw Error();
    t === C.version() && l("\u{1F5D1}\uFE0F Mensagem exclu\xEDda.");
  } catch {
    t === C.version() &&
      l(
        "\u26A0\uFE0F Exclus\xE3o n\xE3o confirmada. Confira a caixa e tente novamente.",
        !0,
      );
  } finally {
    refresh(e.provider);
  }
};
window.addEventListener("pagehide", we);
window.addEventListener("pageshow", ne);
window.addEventListener("blur", () => C.hide());
document.addEventListener("visibilitychange", () => {
  document.hidden ? we() : ne();
});
function xe() {
  (window.clearTimeout(ve), (ve = window.setTimeout(ae, 6e4)));
}
a("code").oninput = xe;
const legacyServer = "https://private-topic.aneety.com";

function serverNotice() {
  l(
    "Servidor configurado: " +
      selected.address +
      ". Leia o convite do terminal para vincular o aparelho.",
    false,
    "providers",
  );
}

function matchProvider(data) {
  for (const provider of providers.values()) {
    if (!provider.authorized) continue;
    for (const address of [provider.address, provider.address + "/"]) {
      if (
        data === address ||
        data === location.origin + "/?provider=" + address
      )
        return provider;
    }
  }
}

async function saveServer(provider) {
  if (provider.registered || provider.device) {
    selectProvider(provider);
    return;
  }
  A = true;
  a("pair").disabled = a("scan").disabled = true;
  try {
    await storage(provider, "server");
    provider.registered = true;
    selected = provider;
    showPage("providers", page !== undefined && page !== "providers");
    serverNotice();
  } catch {
    l(
      "Não foi possível salvar o servidor. Verifique o armazenamento do navegador.",
      true,
    );
  } finally {
    A = false;
    a("pair").disabled = a("scan").disabled = false;
  }
}

de(document, (value) => {
  const provider = matchProvider(value);
  if (provider && !A) {
    void saveServer(provider);
    return true;
  }
  if (!he.test(value)) return false;
  if (selected.device || A) {
    l(
      "[AVISO] Para substituir o aparelho já cadastrado, revogue a chave antiga no terminal. Para outro servidor, leia o QR Code do servidor e selecione-o em Providers.",
    );
  } else {
    showPage("providers", page !== "providers");
    a("code").value = value;
    xe();
    showTemporaryNotice(
      "✅ Código lido. Toque em Criar chave de acesso antes do vencimento.",
    );
  }
  return true;
});
a("scan").addEventListener("click", () => {
  navigationVersion++;
  ae();
});
me(
  window,
  matchMedia("(display-mode: standalone)").matches || navigator.standalone,
  a("install"),
  l,
);
async function ke() {
  let e = await fetch("/reader.json", {
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
  });
  if (
    !e.ok ||
    ((d = await e.json()), location.origin !== d.origin || !d.storage || !Ae) ||
    window.top !== window ||
    d.rpId !== location.hostname
  )
    throw Error();
  const announced = e.headers.get(serverHeader);
  const catalog = e.headers.get(serverHeader + "s");
  const addresses = catalog
    ? catalog.split(",").map((address) => address.trim())
    : [];
  primary = createProvider(announced || location.origin);
  primary.authorized = announced === legacyServer;
  for (const address of addresses) {
    if (
      !address.startsWith("https://") ||
      !URL.canParse(address) ||
      new URL(address).origin !== address
    )
      continue;
    const provider = providers.get(address) ?? createProvider(address);
    provider.authorized = true;
  }
  const saved = await storage(primary, "load", "server");
  if (saved && saved !== announced) {
    l(
      "O servidor configurado não corresponde ao servidor do aplicativo. Confira o endereço com o operador.",
      true,
    );
    return;
  }
  primary.registered = !!saved;
  for (const provider of providers.values()) {
    if (provider !== primary) {
      provider.registered =
        (await storage(provider, "load", "server")) === provider.address;
      if (!provider.registered) continue;
    }
    provider.device = await storage(provider, "load", "device");
  }
  const expected = window.sessionStorage.getItem("new-device");
  const address = window.sessionStorage.getItem("new-provider");
  selected = expected
    ? providers.get(address || primary.address)
    : (registered().find((provider) => provider.device) ??
      registered()[0] ??
      primary);
  if (expected && selected?.device?.id !== expected) throw Error();
  const link = matchProvider(location.origin + "/" + location.search);
  if (link && !link.device && !expected) await saveServer(link);
  else if (!selected.device && selected.registered) serverNotice();
  else if (
    !selected.device &&
    location.search === "?provider=" + legacyServer + "/" &&
    !link
  )
    l("Servidor indisponível. Confira o endereço com o operador.", true);
  window.localStorage.clear();
  window.sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  showPage(selected.device ? "topics" : "providers", false);
  ne();
  a("navigation").hidden = a("scan").hidden = false;
  if (
    (d.rpId &&
      !("serviceWorker" in navigator) &&
      N("\u{1F515} Avisos indispon\xEDveis. Voc\xEA pode ler pela caixa."),
    "serviceWorker" in navigator)
  ) {
    try {
      (await navigator.serviceWorker.register("/sw.js", {
        scope: "/",
        updateViaCache: "none",
      }),
        (R = await navigator.serviceWorker.ready));
    } catch {
      if (!d.rpId) throw Error();
      N("\u{1F515} Avisos indispon\xEDveis. Voc\xEA pode ler pela caixa.");
      return;
    }
    return re();
  }
}
ke().catch(() =>
  l(
    "[ERRO] Recursos de seguran\xE7a indispon\xEDveis. Verifique a origem, o armazenamento e o bloqueio de tela ou use o terminal privado.",
    !0,
  ),
);
