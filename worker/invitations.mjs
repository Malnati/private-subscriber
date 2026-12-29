/* global document, location, navigator, URL, URLSearchParams, history, setTimeout, clearTimeout */
import { createElement } from "react";
import { createRoot } from "react-dom/client";
import { QRCodeSVG } from "qrcode.react";
import { bindScanner } from "./scanner.mjs";
import { destination, servers } from "./destination.mjs";

const el = (id) => document.getElementById(id);
const parse = (link) => {
  if (
    link.origin !== location.origin ||
    link.pathname !== "/" ||
    link.username ||
    link.password ||
    [...link.searchParams.keys()].length !== 2
  )
    return;
  const target = destination(
    link.searchParams.get("server"),
    link.searchParams.get("topic"),
  );
  if (
    !target ||
    (link.hash && !/^#invite=[\w-]{22}\.[\w-]{43}$/.test(link.hash))
  )
    return;
  return { ...target, ticket: link.hash.slice(8) };
};
let ticket, generated, timer, qr;
export function clear() {
  clearTimeout(timer);
  qr?.render(null);
  generated = ticket = null;
  el("share").hidden = el("code").hidden = true;
  el("manual").hidden = el("generate").hidden = false;
  el("generate").onclick =
    el("copy-arrival").onclick =
    el("copy").onclick =
      null;
  el("copy-incoming").hidden = true;
  el("arrival").hidden = true;
  el("user").disabled = el("password").disabled = false;
}
async function copy(value, say) {
  try {
    await navigator.clipboard.writeText(value);
    say("Convite copiado. Cole no app antes de expirar.");
  } catch {
    say(
      "Não foi possível copiar. Confira a permissão da área de transferência.",
      true,
    );
  }
}
export function start(link, ready, say, iosBrowser, loadDecoder) {
  const picker = el("picker");
  for (const server of servers) {
    const option = document.createElement("option");
    option.value = server;
    option.textContent = new URL(server).host;
    el("host").append(option);
  }
  el("change").hidden = false;
  el("change").onclick = () => location.replace("/");
  function open(target) {
    el("link").value = "";
    picker.hidden = el("invalid").hidden = true;
    const { server, topic } = target;
    ticket = target.ticket;
    const clean = "/?" + new URLSearchParams({ server, topic });
    history.replaceState(null, "", clean);
    say();
    if (ticket) {
      el("arrival").hidden = false;
      el("manual").hidden = true;
      el("user").disabled = el("password").disabled = true;
      el("copy-incoming").hidden = !iosBrowser;
      el("copy-arrival").onclick = () =>
        copy(location.origin + clean + "#invite=" + ticket, say);
    }
    ready(server, topic);
  }
  el("pick").onsubmit = (event) => {
    event.preventDefault();
    const target = destination(el("host").value, el("channel").value.trim());
    if (target) open(target);
    else say("Confira o servidor e o nome do tópico.", true);
  };
  function select(value) {
    let target;
    try {
      target = parse(new URL(value.trim()));
    } catch {
      return false;
    }
    if (!target) return false;
    if (picker.hidden) {
      // A new document closes the old stream and discards its session.
      const { server, topic, ticket } = target;
      location.replace(
        location.origin +
          "/?" +
          new URLSearchParams({ server, topic }) +
          (ticket ? "#invite=" + ticket : ""),
      );
    } else open(target);
    return true;
  }
  el("import").onsubmit = (event) => {
    event.preventDefault();
    if (!select(el("link").value))
      say(
        "[ERRO] Link inválido. Cole o link completo do tópico ou do convite do Notifications.",
        true,
      );
    el("link").value = "";
  };
  bindScanner(document, select, loadDecoder);
  const target = parse(link);
  if (target) return open(target);
  picker.hidden = false;
  el("change").hidden = true;
  el("invalid").hidden = !(link.search || link.hash);
  el("description").textContent =
    "Toque na câmera no centro da base da tela para ler o QR Code do catálogo ou de um convite.";
}
export function invited() {
  return Boolean(ticket);
}
export async function claim(request, signal) {
  const response = await request("claim", {
    method: "POST",
    signal,
    headers: { Authorization: "Bearer " + ticket },
  });
  if (!response.ok) throw Error();
  const { session } = await response.json();
  if (!session) throw Error();
  clear();
  return "Bearer " + session;
}
export function offer(request, auth, signal, say) {
  if (!auth.startsWith("Basic ")) return;
  el("share").hidden = false;
  el("generate").onclick = async () => {
    el("generate").disabled = true;
    try {
      const response = await request("invite", {
        method: "POST",
        signal,
        headers: { Authorization: auth },
      });
      if (!response.ok) throw Error();
      const result = await response.json();
      if (signal.aborted) return;
      generated =
        location.origin + "/" + location.search + "#invite=" + result.ticket;
      qr ??= createRoot(el("qr"));
      qr.render(
        createElement(QRCodeSVG, {
          value: generated,
          size: 280,
          marginSize: 4,
          level: "M",
          title: "Convite de uso único",
        }),
      );
      el("code").hidden = false;
      el("generate").hidden = true;
      el("copy").onclick = () => copy(generated, say);
      timer = setTimeout(() => {
        generated = null;
        qr.render(null);
        el("code").hidden = true;
        el("generate").hidden = false;
      }, 600000);
      say();
    } catch {
      if (!signal.aborted)
        say(
          "Não foi possível gerar o convite. Confira o acesso e tente de novo.",
          true,
        );
    } finally {
      el("generate").disabled = false;
    }
  };
}
