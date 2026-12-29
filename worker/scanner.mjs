// Load the bundled decoder only on demand. Frames stay in a detached canvas.
export function bindScanner(doc, accept, load = () => import("./decoder.js")) {
  const browser = doc.defaultView;
  const el = (id) => doc.getElementById(id);
  const button = el("scan");
  const cancel = el("cancel-scan");
  const video = el("camera");
  const status = el("scan-status");
  const panel = el("scan-panel");
  button.hidden = false;
  let current;
  function display(visible, message) {
    panel.hidden = !visible;
    doc.querySelector("main").inert = visible;
    doc.querySelector("header").inert = visible;
    status.textContent = message;
    button.setAttribute("aria-expanded", String(visible));
    button.setAttribute(
      "aria-label",
      visible ? "Fechar câmera" : "Ler QR Code",
    );
    button.title = button.getAttribute("aria-label");
    cancel.textContent = current ? "Cancelar leitura" : "Voltar ao app";
    if (visible) cancel.focus({ preventScroll: true });
    else button.focus({ preventScroll: true });
  }
  const release = (stream) =>
    stream?.getTracks().forEach((track) => track.stop());
  function stop(message, showNotice = true) {
    if (!current) return;
    const session = current;
    current = null;
    browser.clearTimeout(session.timer);
    browser.clearTimeout(session.timeout);
    release(video.srcObject);
    video.srcObject = null;
    video.hidden = true;
    display(showNotice && Boolean(message), message);
  }
  function cancelReading() {
    if (current)
      stop(
        "[LOG] Leitura encerrada. Toque em Ler QR Code para recomeçar.",
        false,
      );
    else if (!panel.hidden) display(false, "");
  }
  cancel.onclick = cancelReading;
  browser.addEventListener("pagehide", cancelReading);
  doc.addEventListener("visibilitychange", () => {
    if (doc.hidden) cancelReading();
  });

  const failure =
    "[ERRO] Câmera ou leitor indisponível. Feche outros apps de câmera e tente novamente ou cole o link.";
  button.onclick = async () => {
    if (!panel.hidden) return cancelReading();
    const devices = browser.navigator.mediaDevices;
    if (!devices?.getUserMedia) {
      display(
        true,
        "[AVISO] Câmera indisponível neste navegador. Abra o app em HTTPS no Safari ou Chrome ou cole o link.",
      );
      return;
    }
    const session = {};
    current = session;
    display(
      true,
      "[LOG] Aguardando a câmera. Permita o acesso para ler o QR Code. O vídeo fica no dispositivo.",
    );
    session.timeout = browser.setTimeout(
      () =>
        stop(
          "[AVISO] Tempo de leitura esgotado. Toque em Ler QR Code para tentar de novo ou cole o link.",
        ),
      60000,
    );
    try {
      const stream = await devices.getUserMedia({
        video: { facingMode: { ideal: "environment" } },
        audio: false,
      });
      if (session !== current) return release(stream);
      video.srcObject = stream;
      for (const track of stream.getTracks())
        track.addEventListener(
          "ended",
          () => {
            if (current === session)
              stop(
                "[AVISO] Câmera interrompida. Toque em Ler QR Code para tentar de novo ou cole o link.",
              );
          },
          { once: true },
        );
      video.hidden = false;
      const [{ default: decode }] = await Promise.all([load(), video.play()]);
      if (session !== current) return;
      status.textContent =
        "[LOG] Câmera ativa. Enquadre o QR Code completo do catálogo ou do convite.";
      const canvas = doc.createElement("canvas");
      const context = canvas.getContext("2d", { willReadFrequently: true });
      function read() {
        if (session !== current) return;
        try {
          const { videoWidth: w, videoHeight: h } = video;
          if (w && h) {
            const scale = Math.min(1, 960 / Math.max(w, h));
            const width = Math.round(w * scale);
            const height = Math.round(h * scale);
            if (canvas.width !== width) canvas.width = width;
            if (canvas.height !== height) canvas.height = height;
            context.drawImage(video, 0, 0, width, height);
            const frame = context.getImageData(0, 0, width, height);
            const code = decode(frame.data, width, height);
            if (code) {
              stop("");
              if (!accept(code.data)) {
                display(
                  true,
                  "[ERRO] QR Code inválido. Use um código de tópico ou convite do Notifications e tente novamente.",
                );
              }
              return;
            }
          }
          session.timer = browser.setTimeout(read, 200);
        } catch {
          stop(failure);
        }
      }
      session.timer = browser.setTimeout(read, 200);
    } catch (error) {
      if (session === current)
        stop(
          error?.name === "NotAllowedError"
            ? "[AVISO] Acesso à câmera negado. Autorize a câmera nas configurações do site ou cole o link."
            : failure,
        );
    }
  };
}
