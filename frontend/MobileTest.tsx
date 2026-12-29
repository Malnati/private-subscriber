import { pushLink } from "./pushLink";
import { useEffect, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import { Eye, EyeOff, Send, Smartphone } from "lucide-react";
import type { Call } from "./Console";
import type { Report } from "./App";
import { Stores, useClipboard } from "./MobileGuide";

export type MobileAccount = {
  server: string;
  username: string;
  topic: string;
  ready: boolean;
};

export async function loadMobileAccount(call: Call) {
  try {
    const account = await call<MobileAccount | undefined>("mobile-test");
    if (!account) return;
    const url = new URL(account.server);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      typeof account.ready !== "boolean" ||
      ![account.username, account.topic].every(
        (value) =>
          typeof value === "string" && /^[a-zA-Z0-9_-]{1,64}$/.test(value),
      )
    )
      return null;
    return account;
  } catch {
    return null;
  }
}

export default function MobileTest({
  reader,
  account,
  call,
}: {
  account: MobileAccount;
  reader?: string;
  call: Call;
}) {
  const { server, username, topic, ready } = account;
  const [password, setPassword] = useState("");
  const { copyButton, feedback, clearCopy } = useClipboard();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<Report & { title: string }>();

  useEffect(() => {
    if (!password) return;
    const timer = window.setTimeout(() => setPassword(""), 60000);
    return () => window.clearTimeout(timer);
  }, [password]);

  async function reveal() {
    clearCopy();
    setError("");
    if (password) {
      setPassword("");
      return;
    }
    setBusy(true);
    try {
      const data = await call<{ password: string }>(
        "mobile-test/password",
        "POST",
      );
      setPassword(data.password);
    } catch {
      setError(
        "Senha indisponível. Atualize o painel e confira a permissão de leitura.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    setPassword("");
    setError("");
    clearCopy();
    setReport(undefined);
    try {
      const title = "Teste " + crypto.randomUUID().slice(0, 8);
      const result = await call<Report>("notifications/test", "POST", {
        topic,
        title,
        message: "Confirme o código do título no painel Notifications.",
      });
      const { status, code } = result;
      const accepted =
        typeof status === "number" && status >= 200 && status < 300;
      if (code === "SENT" && !accepted) throw Error();
      const action =
        status === 403
          ? "Confira a permissão de escrita do publicador no tópico."
          : result.action;
      setReport({ ...result, action, title });
    } catch {
      setError(
        "Não foi possível confirmar o envio. Confira a conexão e a configuração do ntfy.",
      );
    } finally {
      setBusy(false);
    }
  }

  const fields = [
    ["Servidor", server],
    ["Usuário", username],
    ["Senha", password],
    ["Tópico", topic],
  ];
  return (
    <section className="guide mobile-test" aria-labelledby="mobile-heading">
      <h2 id="mobile-heading">
        <Smartphone aria-hidden="true" />
        Teste de entrega no celular
      </h2>
      <div className="guide-body">
        <div>
          <p>
            Use a conta de leitura no ntfy. A passkey do painel é exclusiva do
            Notifications.
          </p>
          <dl>
            {fields.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  <code>{value || "••••••••"}</code>
                  {label === "Senha" && (
                    <button
                      className="quiet"
                      disabled={!ready || busy}
                      onClick={reveal}
                      aria-label={password ? "Ocultar senha" : "Mostrar senha"}
                    >
                      {password ? <EyeOff size={16} /> : <Eye size={16} />}
                      {password ? "Ocultar" : "Mostrar"}
                    </button>
                  )}
                  {copyButton(label, ready ? value : "")}
                </dd>
              </div>
            ))}
          </dl>
          {feedback}
        </div>
        <div>
          <p>
            Escaneie o QR Code no Android ou iPhone para abrir o leitor web sem
            passar pela loja. O servidor e o tópico já estão preenchidos.
          </p>
          <div className="downloads">
            {ready && (
              <a
                href={pushLink(server, topic, reader)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <QRCodeCanvas
                  role="img"
                  aria-label="QR Code para assinar o tópico no Android e no iPhone"
                  value={pushLink(server, topic, reader)}
                  size={174}
                  level="M"
                  marginSize={4}
                />
                Abrir leitor web
              </a>
            )}
          </div>
          {ready && <PhoneSteps />}
        </div>
        <div className="actions">
          {ready ? (
            <strong>Somente leitura · Pronto para testar</strong>
          ) : (
            <strong>
              Teste indisponível. Confira as permissões e atualize o painel.
            </strong>
          )}
          <button disabled={!ready || busy} onClick={send}>
            <Send size={16} />
            Enviar teste
          </button>
        </div>
        {error && (
          <p role="alert">
            {error.startsWith("[") ? error : "[ERRO] " + error}
          </p>
        )}
        {report && (
          <div role={report.code === "SENT" ? "status" : "alert"}>
            {report.code === "SENT" && (
              <strong>Confira no celular: {report.title}</strong>
            )}
            <div>
              HTTP {report.status ?? "—"} · {report.latency_ms} ms ·{" "}
              {report.code} · {report.message} {report.action}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

function PhoneSteps() {
  return (
    <div className="phone-steps">
      <details>
        <summary>Configurar no Android</summary>
        <p>
          No leitor web, conecte com os dados do dispositivo e ative as
          notificações. Para instalar, use o menu do navegador.
        </p>
        <p>Alternativa com o app nativo</p>
        <ol>
          <li>
            Toque em <strong>+</strong>. Em{" "}
            <strong>Inscrever-se em tópico</strong>, copie o Tópico em{" "}
            <strong>Nome do tópico</strong>.
          </li>
          <li>
            Marque <strong>Usar outro servidor</strong>. Copie o Servidor em{" "}
            <strong>URL do Serviço</strong> e toque em{" "}
            <strong>Inscrever-se</strong>.
          </li>
          <li>
            Em <strong>Login necessário</strong>, use os dados do leitor em{" "}
            <strong>Nome de usuário</strong> e <strong>Senha</strong>. Selecione{" "}
            <strong>Mostrar</strong> no painel e depois <strong>Ocultar</strong>
            . Toque em <strong>Entrar</strong> no aplicativo.
          </li>
          <li>
            Confira o tópico na lista. Mantenha{" "}
            <strong>Entrega instantânea em modo descanso</strong> ativa quando
            disponível e permita a execução em segundo plano.
          </li>
        </ol>
      </details>
      <details>
        <summary>Configurar no iPhone</summary>
        <p>
          No Safari, escolha Compartilhar → Adicionar à Tela de Início. Abra
          pelo ícone, conecte e ative as notificações. Requer iOS 16.4 ou
          posterior.
        </p>
        <p>Alternativa com o app nativo</p>
        <ol>
          <li>
            Toque em <strong>+</strong>. Em <strong>Add subscription</strong>,
            copie o Tópico em <strong>Topic name</strong>.
          </li>
          <li>
            Ative <strong>Use another server</strong>. Copie o Servidor em{" "}
            <strong>Service URL</strong> e toque em <strong>Subscribe</strong>.
          </li>
          <li>
            Em <strong>Login required</strong>, use os dados do leitor em{" "}
            <strong>Username</strong> e <strong>Password</strong>. Selecione{" "}
            <strong>Mostrar</strong> no painel e depois <strong>Ocultar</strong>
            . Toque novamente em <strong>Subscribe</strong>.
          </li>
          <li>
            Confira o tópico na lista e ative{" "}
            <strong>
              Ajustes → Notificações → ntfy → Permitir Notificações
            </strong>
            . Marque <strong>Tela Bloqueada</strong>.
          </li>
        </ol>
      </details>
      <details>
        <summary>Aplicativos nativos opcionais</summary>
        <Stores />
      </details>
      <p>
        Selecione <strong>Enviar teste</strong> e compare o código com o título
        recebido no celular. Repita com o aplicativo em segundo plano. Faça um
        terceiro envio com a tela bloqueada.
      </p>
    </div>
  );
}
