// src/frontend/MobileGuide.tsx
import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  ExternalLink,
  Smartphone,
  TriangleAlert,
} from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";

const guideId = "instalar-ntfy";
export default function MobileGuide({
  authenticated = false,
  server,
  panelAccount,
}: {
  panelAccount?: boolean;
  authenticated?: boolean;
  server?: string;
}) {
  const fields = [
    ...(server ? [["Servidor", server]] : []),
    ...(panelAccount ? [] : [["Tópico de exemplo", "financeiro"]]),
  ];
  const section = useRef<HTMLElement>(null);
  const { copyButton, feedback } = useClipboard();

  useEffect(() => {
    // The browser may have looked for the fragment before React mounted.
    if (!authenticated && location.hash === "#" + guideId) {
      section.current?.focus({ preventScroll: true });
      section.current?.scrollIntoView();
    }
  }, [authenticated]);

  return (
    <section
      className="guide"
      id={guideId}
      ref={section}
      tabIndex={-1}
      aria-labelledby="nt-guide-title"
    >
      <h2 id="nt-guide-title">
        <Smartphone aria-hidden="true" />
        {authenticated
          ? "Aplicativo móvel"
          : "Receba notificações no seu celular"}
      </h2>
      <div className="guide-body install-guide">
        <div>
          <p>
            Para usar o leitor web sem loja, entre em{" "}
            <strong>Meus tópicos</strong> e escaneie o QR Code da assinatura. O
            código abaixo abre a ajuda dos aplicativos nativos do{" "}
            <strong>ntfy</strong>.
          </p>
          <div className="downloads">
            <QRCodeCanvas
              value={`${location.origin}/notifications/#${guideId}`}
              size={123}
              marginSize={4}
              level="M"
              role="img"
              aria-label="QR Code para o guia público de instalação do ntfy"
            />
            <Stores />
          </div>
        </div>
        <div>
          <h3>Como configurar o app nativo</h3>
          <ol>
            <li>Instale e abra o aplicativo.</li>
            <li>Permita o recebimento de notificações.</li>
            <li>
              Toque em <strong>+</strong> para adicionar uma assinatura.
            </li>
            <li>Selecione a opção de servidor personalizado.</li>
            <li>
              {panelAccount ? (
                <>
                  No painel, abra <strong>Teste de entrega no celular</strong>{" "}
                  para consultar o tópico e os dados de acesso.
                </>
              ) : (
                "Use o servidor e o tópico indicados pelo administrador."
              )}
            </li>
          </ol>
        </div>
        <dl>
          {fields.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>
                <code>{value}</code>
                {copyButton(label, value)}
              </dd>
            </div>
          ))}
          <div>
            <dt>Autenticação</dt>
            <dd>
              {panelAccount
                ? "Use a conta de leitura exibida no painel."
                : "Credenciais de leitura fornecidas pelo administrador"}
            </dd>
          </div>
        </dl>
        <div>
          {feedback}
          <p className="warning">
            <TriangleAlert size={18} aria-hidden="true" />
            <span>
              <strong>Atenção!</strong> Use o servidor indicado no painel em vez
              do servidor público padrão <strong>ntfy.sh</strong>.
            </span>
          </p>
          {authenticated && (
            <p>
              Após assinar o tópico, selecione <strong>Enviar teste</strong> e
              confirme o recebimento no celular.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

export function Stores() {
  return (
    <div className="stores">
      <a
        href="https://apps.apple.com/br/app/ntfy/id1625396347"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span>
          Baixar na App Store<small>iPhone e iPad</small>
        </span>
        <ExternalLink size={16} aria-hidden="true" />
      </a>
      <a
        href="https://play.google.com/store/apps/details?id=io.heckel.ntfy"
        target="_blank"
        rel="noopener noreferrer"
      >
        <span>
          Disponível no Google Play<small>Android</small>
        </span>
        <ExternalLink size={16} aria-hidden="true" />
      </a>
    </div>
  );
}

export function useClipboard() {
  const [copied, setCopied] = useState("");
  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(""), 4000);
    return () => window.clearTimeout(timeout);
  }, [copied]);

  async function copy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setCopied("error");
    }
  }

  const copyButton = (label: string, value: string) => (
    <button
      type="button"
      disabled={!value}
      className="quiet"
      aria-label={`Copiar ${label}${copied === label ? " · Copiado" : ""}`}
      onClick={() => copy(label, value)}
    >
      {copied === label ? <Check size={15} /> : <Copy size={15} />}
      {copied === label ? "Copiado" : "Copiar"}
    </button>
  );
  const feedback = (
    <div
      aria-live="polite"
      className={copied === "error" ? "copy-error" : "sr-only"}
    >
      {copied === "error"
        ? "[ERRO] Não foi possível copiar. Selecione o valor e copie manualmente."
        : copied &&
          "[LOG] " + copied + " copiado. Cole no campo correspondente."}
    </div>
  );
  return { copyButton, feedback, clearCopy: () => setCopied("") };
}
