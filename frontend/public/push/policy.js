/* global document, URL, console */
// Keep diagnostics in this tab. Do not log the event, URL, code sample or invite.
(() => {
  const known = new Set([
    "app.js",
    "install.js",
    "invitations.js",
    "policy.js",
    "sw.js",
    "decoder.js",
  ]);
  const reported = new Set();
  function sourceLabel(sourceFile) {
    if (!sourceFile) return "não informada pelo navegador";
    try {
      const source = new URL(sourceFile);
      if (source.origin !== document.location.origin)
        return "externa ao leitor";
      const name = source.pathname.slice(1);
      if (known.has(name)) return name;
    } catch {
      return "origem inválida";
    }
    return "não identificada";
  }

  document.addEventListener("securitypolicyviolation", (event) => {
    if (
      event.disposition !== "enforce" ||
      event.effectiveDirective !== "script-src" ||
      event.blockedURI !== "eval"
    )
      return;
    const source = sourceLabel(event.sourceFile);
    if (reported.has(source)) return;
    reported.add(source);
    const line =
      Number.isSafeInteger(event.lineNumber) && event.lineNumber > 0
        ? ", linha " + event.lineNumber
        : "";
    console.warn(
      `[AVISO] A CSP bloqueou eval. Origem ${source}${line}. Confira a origem e os redirecionamentos no painel Rede do navegador antes de prosseguir. Não compartilhe links privados.`,
    );
  });
})();
