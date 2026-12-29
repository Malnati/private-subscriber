// Keep the browser's automatic installation UI available. The button is an
// additional entry point, and each prompt event is usable only once.
export function bindInstall(browser, installed, button, say) {
  if (installed) return;
  function hide() {
    button.hidden = true;
    button.onclick = null;
  }
  browser.addEventListener("appinstalled", () => {
    installed = true;
    hide();
    say(
      "[LOG] Notifications instalado. Abra o app pelo ícone para conectar o tópico.",
    );
  });
  browser.addEventListener("beforeinstallprompt", (event) => {
    if (installed || typeof event.prompt !== "function") return;
    button.hidden = false;
    button.onclick = async () => {
      hide();
      try {
        const result = await event.prompt();
        if (!installed && result?.outcome === "dismissed")
          say(
            "[AVISO] Instalação cancelada. Use o menu do navegador para tentar de novo.",
          );
      } catch {
        if (!installed)
          say(
            "[AVISO] Diálogo indisponível. Use o menu do navegador para instalar o app.",
          );
      }
    };
  });
}
