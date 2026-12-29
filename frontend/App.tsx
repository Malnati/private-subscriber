// src/frontend/App.tsx
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { authenticate, ceremony } from "./passkeys";
import {
  BellRing,
  ArrowRight,
  CircleHelp,
  LogOut,
  Menu,
  UserRound,
  LockKeyhole,
  Send,
  SlidersHorizontal,
  Trash2,
  Check,
  Radio,
} from "lucide-react";
import styles from "./style.css?inline";
import { readerOrigin } from "./pushLink";
import Console, { invitation } from "./Console";
import MobileGuide from "./MobileGuide";
import Tutorial from "./Tutorial";
import type { MobileAccount } from "./MobileTest";

const defaults = {
  url: "",
  topic: "geral",
  grafana_topic: "grafana",
  deploy_topic: "deploy",
  mode: "none",
  username: "",
  priority: 3,
  timeout: 8,
};
type Config = typeof defaults;
type Stored = Config & { has_secret: boolean };
type Session = {
  reader?: string;

  staging?: { server: string; revision: string };
};
type Runtime = {
  panelOrigin?: string;
  rpId?: string;
  authentication: string;
  environment?: string;
  ntfyUrl?: string;
  revision?: string;
  installation?: string;
};

type Health = Partial<Runtime> & { management?: string };

async function readJson(path: string, signal: AbortSignal) {
  const response = await fetch(path, {
    signal,
    cache: "no-store",
    redirect: "error",
  });
  if (!response.ok) throw Error();
  return response.json();
}

export function validateRuntime(
  runtime: Runtime,
  health: Health | undefined,
  origin: string,
): Session["staging"] {
  const { panelOrigin, rpId, environment, installation, revision, ntfyUrl } =
    runtime;
  const auth = new URL(origin);
  if (runtime.authentication !== "passkey") throw Error();
  const markers = [
    "environment",
    "installation",
    "ntfyUrl",
    "panelOrigin",
    "rpId",
  ] as const;
  if (
    origin !== import.meta.env.VITE_NOTIFICATIONS_SITE &&
    revision === undefined &&
    markers.every(
      (key) => runtime[key] === undefined && health?.[key] === undefined,
    )
  )
    return;
  if (
    environment !== "homologacao" ||
    !health ||
    health.management !== "enabled" ||
    markers.some((key) => runtime[key] !== health[key]) ||
    health.revision !== revision ||
    typeof revision !== "string" ||
    !/^[a-f0-9]{40}$/.test(revision) ||
    typeof installation !== "string" ||
    !/^[a-f0-9]{32}$/.test(installation) ||
    auth.protocol !== "https:" ||
    rpId !== auth.hostname ||
    panelOrigin?.replace(/:443$/, "") !== origin ||
    !ntfyUrl
  )
    throw Error();
  const server = new URL(ntfyUrl);
  const registered = origin === import.meta.env.VITE_NOTIFICATIONS_SITE;
  if (
    server.protocol !== "https:" ||
    server.origin !== ntfyUrl.replace(/:443$/, "") ||
    server.origin === origin ||
    registered !==
      (server.origin === import.meta.env.VITE_NOTIFICATIONS_PUSH) ||
    [auth, server].some((url) => url.hostname.endsWith("."))
  )
    throw Error();

  return { server: ntfyUrl, revision };
}

async function verifyInstallation(
  runtime: Runtime,
  health: Health | undefined,
  signal: AbortSignal,
) {
  const staging = validateRuntime(runtime, health, location.origin);
  if (!staging) return;
  const { rpId, installation, revision } = runtime;
  const proof = await readJson(base + "api/v1/auth/installation", signal);
  if (
    proof.compatible !== true ||
    proof.rpId !== rpId ||
    proof.installation !== installation ||
    proof.revision !== revision
  )
    throw Error();
  return staging;
}

export type Report = {
  status: number | null;
  latency_ms: number;
  message: string;
  action: string;
  code: string;
};
const base = "/notifications/";
const topics = {
  topic: "Tópico padrão",
  grafana_topic: "Grafana",
  deploy_topic: "Deploy",
};
const levels = ["Mínima", "Baixa", "Normal", "Alta", "Urgente"];
const denied =
  "Acesso negado. Peça ao administrador para verificar sua permissão e o prazo de acesso.";

const activationPattern = /^#(?:activate|convite)=([a-zA-Z0-9_-]{43})$/;

export default function App() {
  const token = useRef("");
  const [access, setAccess] = useState("");
  const [mobile, setMobile] = useState<MobileAccount>();
  const [managed, setManaged] = useState(false);
  const [invite, setInvite] = useState(invitation);
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [offline, setOffline] = useState(false);

  const [user, setUser] = useState("");
  useEffect(() => {
    function readActivation() {
      if (!/^#(activate|convite)=/.test(location.hash)) return;
      const code = activationPattern.exec(location.hash)?.[1];
      history.replaceState(null, "", location.pathname + location.search);
      setInvite(code || null);
      setError(code ? "" : "Link incompleto. Abra o arquivo ativacao.txt.");
    }
    readActivation();
    window.addEventListener("hashchange", readActivation);
    return () => window.removeEventListener("hashchange", readActivation);
  }, []);
  useEffect(() => {
    if (invite)
      history.replaceState(null, "", location.pathname + location.search);
    const controller = new AbortController();

    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(6000),
    ]);
    const health = readJson(base + "api/v1/health", signal)
      .then((info) => {
        if (info.status !== "ok") throw Error();
        return info;
      })
      .catch(() => {
        if (!controller.signal.aborted) setOffline(true);
      });
    Promise.all([readJson(base + "runtime.json", signal), health])
      .then(async ([data, info]) => {
        const staging = await verifyInstallation(data, info, signal);
        if (controller.signal.aborted) return;

        setManaged(info?.management === "enabled");
        setSession({
          staging,
          reader: readerOrigin(data.readerOrigin),
        });
      })
      .catch(() => {
        if (!controller.signal.aborted)
          setError(
            "Configuração indisponível. Confira o endereço do ambiente e recarregue a página.",
          );
      });
    return () => {
      controller.abort();
      if (token.current)
        void ceremony("logout", {}, token.current).catch(() => {});
      token.current = "";
    };
  }, []);
  async function openActivation(file: File) {
    setBusy(true);
    try {
      if (file.size > 512) throw Error();
      const link = (await file.text()).trim();
      const prefix = location.origin + base;
      const code = activationPattern.exec(link.slice(prefix.length))?.[1];
      if (!link.startsWith(prefix) || !code) throw Error();
      setInvite(code || null);
      setError("");
    } catch {
      setError("Arquivo inválido. Escolha o ativacao.txt desta instalação.");
    } finally {
      setBusy(false);
    }
  }
  function logout(reason = "") {
    if (token.current)
      void ceremony("logout", {}, token.current).catch(() => {});
    token.current = "";
    setAccess("");
    setMobile(undefined);
    setUser("");
    setError(reason);
  }
  useEffect(() => {
    if (!access) return;
    const timer = window.setTimeout(async () => {
      try {
        const next = await ceremony("rotate", {}, access);
        if (token.current !== access) {
          await ceremony("logout", {}, next.token);
          return;
        }
        token.current = next.token;
        setAccess(next.token);
      } catch {
        if (token.current === access)
          logout("Sua sessão expirou. Entre novamente.");
      }
    }, 300000);
    return () => window.clearTimeout(timer);
  }, [access]);
  async function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!session || busy) return;
    const form = e.currentTarget;
    const code = invite || String(new FormData(form).get("code") || "").trim();
    form.reset();
    setBusy(true);
    setError("");
    try {
      const result = await authenticate(code);
      if (!form.isConnected) {
        if (result.token) await ceremony("logout", {}, result.token);
        return;
      }
      if (
        ![result.token, result.id, result.name].every(
          (v) => typeof v === "string" && v.trim(),
        )
      ) {
        logout("Resposta incompatível com este ambiente.");
        return;
      }
      token.current = result.token;
      setAccess(result.token);
      setInvite(null);
      setUser(result.name);
    } catch (err) {
      const status = err instanceof Response ? err.status : 0;
      if (status === 400 || status === 401)
        logout(
          "Chave de acesso inválida. Confira o ambiente e tente novamente.",
        );
      else if (status === 404)
        logout("Rota ou convite indisponível. Confira o endereço e o prazo.");
      else if (status === 403) logout(denied);
      else if (status === 429)
        logout("Muitas tentativas de login. Tente novamente mais tarde.");
      else logout("Autenticação indisponível ou cancelada. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  const server =
    session?.staging?.server ??
    (location.origin === import.meta.env.VITE_NOTIFICATIONS_SITE
      ? import.meta.env.VITE_NOTIFICATIONS_PUSH
      : undefined);
  return (
    <div className="nt">
      <style>{styles}</style>
      <header>
        {session?.staging && (
          <div className="staging">
            <strong>Homologação</strong> · Versão{" "}
            {session.staging.revision.slice(0, 8)}
            {import.meta.env.VITE_NOTIFICATIONS_UI_REVISION &&
              " · Interface " +
                import.meta.env.VITE_NOTIFICATIONS_UI_REVISION.slice(0, 8)}
          </div>
        )}
        <div className="bar">
          <strong>
            <span className="logo">
              <BellRing size={21} />
            </span>
            Notifications
          </strong>
          <HeaderActions
            server={server}
            mobile={mobile}
            key={user}
            user={user}
            logout={() => logout()}
          />
        </div>
      </header>
      {user && session ? (
        managed ? (
          <Console
            reader={session.reader}
            expectedServer={session.staging?.server}
            onMobile={setMobile}
            token={access}
            logout={logout}
          >
            <Workspace token={access} logout={logout} managed />
          </Console>
        ) : (
          <Workspace token={access} logout={logout} server={server} />
        )
      ) : (
        <main className="login">
          <form onSubmit={login}>
            <div className="signal">
              <Radio size={36} />
            </div>
            <h1>Acesse sua conta</h1>
            <p>
              {invite
                ? "Confirme o convite registrando uma passkey neste dispositivo."
                : "Use sua passkey para entrar. Para registrar uma chave, informe o código emitido no terminal privado."}
            </p>
            {offline && (
              <p role="status">
                [AVISO] O serviço de notificações está indisponível. Recarregue
                a página para tentar novamente.
              </p>
            )}
            {!invite && (
              <label>
                Código de cadastro (opcional)
                <input
                  name="code"
                  type="password"
                  autoComplete="off"
                  maxLength={64}
                />
              </label>
            )}
            {error && (
              <p role="alert">
                {error.startsWith("[") ? error : "[ERRO] " + error}
              </p>
            )}
            <button disabled={!session || busy}>
              {busy ? "Entrando…" : invite ? "Ativar conta" : "Entrar"}
              <ArrowRight size={17} />
            </button>
            {invite && (
              <button
                type="button"
                disabled={busy}
                onClick={() => setInvite(null)}
              >
                Cancelar convite
              </button>
            )}
            {session?.staging && !invite && (
              <label>
                Primeiro acesso? Abrir ativacao.txt
                <input
                  type="file"
                  accept=".txt"
                  disabled={busy}
                  onChange={(event) => {
                    const input = event.currentTarget;
                    const file = input.files?.[0];
                    input.value = "";
                    if (file) void openActivation(file);
                  }}
                />
              </label>
            )}
            <a className="guide-link" href="#instalar-ntfy">
              Instalar o ntfy no celular
            </a>
          </form>
          <MobileGuide server={server} panelAccount={!!session?.staging} />
        </main>
      )}
    </div>
  );
}

function HeaderActions({
  user,
  logout,
  mobile,
  server,
}: {
  server?: string;
  user: string;
  logout: () => void;
  mobile?: MobileAccount;
}) {
  const [expanded, setExpanded] = useState(false);
  const [tutorial, setTutorial] = useState(false);
  const menuId = useId();
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!expanded) return;
    function dismiss(event: Event) {
      if (!container.current?.contains(event.target as Node))
        setExpanded(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExpanded(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [expanded]);

  const help = (
    <button
      type="button"
      className="quiet tutorial-launch"
      aria-haspopup="dialog"
      onClick={(event) => {
        // The menu closes before the dialog restores focus.
        (trigger.current ?? event.currentTarget).focus();
        setExpanded(false);
        setTutorial(true);
      }}
    >
      <CircleHelp size={18} aria-hidden="true" />
      Ajuda
    </button>
  );
  return (
    <>
      {user ? (
        <div className="account-menu" ref={container}>
          <button
            type="button"
            ref={trigger}
            className="quiet"
            aria-label="Menu do usuário"
            aria-expanded={expanded}
            aria-controls={menuId}
            onClick={() => setExpanded(!expanded)}
          >
            <Menu size={24} aria-hidden="true" />
          </button>
          <div className="account" id={menuId} hidden={!expanded}>
            <div className="identity">
              <UserRound size={18} aria-hidden="true" />
              <bdi>{user}</bdi>
            </div>
            {help}
            <button type="button" className="quiet" onClick={logout}>
              <LogOut size={18} aria-hidden="true" />
              Sair
            </button>
          </div>
        </div>
      ) : (
        help
      )}
      {tutorial && (
        <Tutorial
          server={server}
          mobile={mobile}
          onClose={() => setTutorial(false)}
        />
      )}
    </>
  );
}

function Workspace({
  token,
  logout,
  server,
  managed = false,
}: {
  server?: string;
  managed?: boolean;
  token: string;
  logout: (reason: string) => void;
}) {
  const [saved, setSaved] = useState<Stored>();
  const [cfg, setCfg] = useState(defaults);
  const [secret, setSecret] = useState("");
  const [source, setSource] = useState("current");
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [report, setReport] = useState<Report>();
  const [controller] = useState(() => new AbortController());
  async function request(path: string, method = "GET", body?: unknown) {
    const response = await fetch(base + "api/v1/" + path, {
      method,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    if (response.status === 401) {
      logout("Sua sessão expirou. Entre novamente.");
      return;
    }
    if (response.status === 403) {
      logout(denied);
      return;
    }
    const data = await response.json();
    if (
      response.status === 404 &&
      data.code === "NO_CONFIG" &&
      method === "GET"
    )
      return;
    if (!response.ok) {
      setError(
        data.message && data.action
          ? data.message + " " + data.action
          : "Falha no serviço. Confira os dados e tente novamente.",
      );
      return;
    }
    return data;
  }
  function apply(data?: Stored) {
    setSaved(data);
    const next = { ...defaults };
    if (data)
      Object.assign(
        next,
        Object.fromEntries(
          Object.keys(defaults).map((k) => [k, data[k as keyof Config]]),
        ),
      );
    setCfg(next);
    setSecret("");
    setSource(data ? "saved" : "current");
  }
  async function execute(fn: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    setReport(undefined);
    try {
      await fn();
    } catch {
      if (!controller.signal.aborted)
        setError("Conexão indisponível. Verifique a rede e tente novamente.");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void execute(async () => apply(await request("config")));
    return () => controller.abort();
  }, []);
  const keep =
    saved?.has_secret &&
    cfg.url === saved.url &&
    cfg.mode === saved.mode &&
    cfg.username === saved.username;
  const topicFields: (keyof typeof topics)[] = managed
    ? ["topic"]
    : ["topic", "grafana_topic", "deploy_topic"];
  const credentialHint = keep
    ? "Deixe vazio para manter"
    : "Digite a credencial";
  const config = { ...cfg, secret };
  function edit(patch: Partial<Config>) {
    if ("url" in patch || "mode" in patch || "username" in patch) setSecret("");
    setCfg({ ...cfg, ...patch });
    setNotice("");
    setReport(undefined);
  }
  function save(e: FormEvent) {
    e.preventDefault();
    void execute(async () => {
      const data = await request("config", "PUT", config);
      if (data) {
        apply(data);
        setNotice("Configuração salva. Envie um teste para conferir.");
      }
    });
  }
  function remove() {
    if (
      window.confirm(
        managed
          ? "Excluir a configuração e a credencial? Para retomar os envios, será preciso configurar o ntfy fora do painel."
          : "Excluir a configuração e a credencial? O envio será interrompido.",
      )
    )
      void execute(async () => {
        const data = await request("config", "DELETE");
        if (data) {
          apply();
          setNotice(data.message + " " + data.action);
        }
      });
  }
  function test(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (
      source === "current" &&
      !(
        document.getElementById("nt-config") as HTMLFormElement
      ).reportValidity()
    )
      return;
    const f = new FormData(e.currentTarget);
    void execute(async () =>
      setReport(
        await request("notifications/test", "POST", {
          config: source === "current" ? config : undefined,
          topic: f.get("topic") || undefined,
          priority: Number(f.get("priority")) || undefined,
          title: f.get("title"),
          message: f.get("message"),
        }),
      ),
    );
  }
  if (managed && !saved) {
    if (busy)
      return <p role="status">[LOG] Carregando configuração… Aguarde.</p>;
    return (
      <p role="alert">
        {error ||
          "[AVISO] O ntfy não está configurado. Configure-o na instalação para habilitar os envios."}
      </p>
    );
  }
  return (
    <main className="workspace">
      {!managed && (
        <>
          <h1>Central de notificações</h1>
          <p>Configure o ntfy e verifique a entrega no seu dispositivo.</p>
        </>
      )}
      {error && (
        <p role="alert">{error.startsWith("[") ? error : "[ERRO] " + error}</p>
      )}
      {notice && (
        <p role="status">
          {notice.startsWith("[") ? notice : "[LOG] " + notice}
        </p>
      )}
      <div className="columns">
        <form id="nt-config" onSubmit={save}>
          <h2>
            <SlidersHorizontal />
            Configuração do ntfy
          </h2>
          <fieldset disabled={busy}>
            <label>
              URL do servidor
              <input
                readOnly={managed}
                required={!managed}
                type="url"
                pattern="https://.+"
                value={cfg.url}
                placeholder="https://ntfy.exemplo.com"
                onChange={(e) => edit({ url: e.target.value })}
              />
            </label>
            <div className="row">
              {topicFields.map((k) => (
                <label key={k}>
                  {topics[k]}
                  <input
                    readOnly={managed}
                    required={!managed}
                    maxLength={64}
                    pattern="[A-Za-z0-9_\-]+"
                    value={cfg[k]}
                    onChange={(e) => edit({ [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <label>
              Autenticação
              <select
                disabled={managed}
                value={cfg.mode}
                onChange={(e) => edit({ mode: e.target.value, username: "" })}
              >
                <option value="none">Sem autenticação</option>
                <option value="basic">Basic · usuário e senha</option>
                <option value="bearer">Bearer · token</option>
              </select>
            </label>
            {cfg.mode !== "none" && (
              <div className="row">
                {cfg.mode === "basic" && (
                  <label>
                    Usuário
                    <input
                      readOnly={managed}
                      required={!managed}
                      value={cfg.username}
                      onChange={(e) => edit({ username: e.target.value })}
                    />
                  </label>
                )}
                <label>
                  {cfg.mode === "basic" ? "Senha do ntfy" : "Token de acesso"}
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={secret}
                    readOnly={managed}
                    required={!managed && !keep}
                    placeholder={
                      managed
                        ? keep
                          ? "••••••••"
                          : "Não cadastrada"
                        : credentialHint
                    }
                    onChange={(e) => setSecret(e.target.value)}
                  />
                </label>
              </div>
            )}
            <div className="row">
              <label>
                Prioridade padrão
                <select
                  value={cfg.priority}
                  onChange={(e) => edit({ priority: Number(e.target.value) })}
                >
                  {levels.map((x, i) => (
                    <option value={i + 1} key={x}>
                      {i + 1} · {x}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Tempo limite (s)
                <input
                  type="number"
                  min={1}
                  max={60}
                  required
                  value={cfg.timeout || ""}
                  onChange={(e) => edit({ timeout: Number(e.target.value) })}
                />
              </label>
            </div>
            <small>
              <LockKeyhole size={15} />
              {managed
                ? "O servidor, o tópico padrão e as credenciais são definidos na instalação."
                : "A credencial é criptografada ao salvar."}
            </small>
            <div className="actions">
              <button>
                <Check size={17} />
                Salvar configuração
              </button>
              {saved && (
                <button type="button" className="quiet danger" onClick={remove}>
                  <Trash2 size={16} />
                  Excluir
                </button>
              )}
            </div>
          </fieldset>
        </form>
        <div className="delivery">
          <form onSubmit={test}>
            <h2>
              <Send />
              Teste de entrega
            </h2>
            <fieldset disabled={busy}>
              <label>
                Usar configuração
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                >
                  <option value="saved" disabled={!saved}>
                    Salva
                  </option>
                  <option value="current">Formulário atual</option>
                </select>
              </label>
              <div className="row">
                <label>
                  Tópico
                  <input
                    name="topic"
                    placeholder={(source === "saved" ? saved : cfg)?.topic}
                    maxLength={64}
                  />
                </label>
                <label>
                  Prioridade
                  <select name="priority">
                    <option value="">Padrão</option>
                    {levels.map((x, i) => (
                      <option value={i + 1} key={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label>
                Título
                <input
                  name="title"
                  defaultValue="Teste de entrega"
                  maxLength={200}
                  required
                />
              </label>
              <label>
                Mensagem
                <textarea
                  name="message"
                  rows={3}
                  defaultValue="Notificação de teste recebida. Confirme a entrega no painel."
                  required
                  maxLength={4000}
                />
              </label>
              <button>
                <Send size={16} />
                Enviar teste
              </button>
              {report && (
                <div role={report.code === "SENT" ? "status" : "alert"}>
                  <strong>
                    HTTP {report.status ?? "—"} · {report.latency_ms} ms
                  </strong>
                  <br />
                  {report.code} · {report.message} {report.action}
                </div>
              )}
            </fieldset>
          </form>
          {!managed && <MobileGuide authenticated server={server} />}
        </div>
      </div>
    </main>
  );
}
