import { pushLink } from "./pushLink";
import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  LayoutDashboard,
  Hash,
  UsersRound,
  ShieldCheck,
  Blocks,
  History,
  Smartphone,
  Settings,
  RefreshCw,
  Plus,
  ChevronRight,
  Search,
} from "lucide-react";
import MobileGuide from "./MobileGuide";
import MobileTest, {
  loadMobileAccount,
  type MobileAccount,
} from "./MobileTest";
import consoleStyles from "./console.css?inline";

const api = "/notifications/api/v1/";
export const invitation = () =>
  new URLSearchParams(location.hash.slice(1)).get("convite");
export type Call = <T>(
  path: string,
  method?: string,
  data?: unknown,
) => Promise<T>;
type Topic = {
  topic: string;
  name: string;
  active: boolean;
  description: string;
  priority: number;
  managed: boolean;
};
type User = {
  id: string;
  name: string;
  email: string;
  admin: boolean;
  active: boolean;
  expires: number | null;
};
type Rule = {
  principal: string;
  topic: string;
  desired: string;
  applied: string | null;
  access: string;
  failed: boolean;
};
type MyTopic = Pick<Topic, "name" | "topic" | "priority" | "description"> & {
  access: string;
};
type Profile = { admin: boolean; server: string; topics: MyTopic[] };
type Integration = { id: string; name: string; active: boolean; topic: string };
type Log = {
  id: string;
  at: number;
  actor: string;
  target: string;
  action: string;
  result: string;
  priority: number;
};
const nav = [
  ["Dashboard", LayoutDashboard],
  ["Tópicos", Hash],
  ["Usuários", UsersRound],
  ["Permissões", ShieldCheck],
  ["Aplicações", Blocks],
  ["Histórico", History],
  ["Meus tópicos", Smartphone],
  ["Configurações", Settings],
] as const;
const levels: Record<string, string> = {
  deny: "Sem acesso",
  "read-only": "Leitura",
  "write-only": "Envio",
  "read-write": "Leitura e envio",
};
type Existing = {
  available: boolean;
  grants: Pick<Rule, "principal" | "topic" | "access">[];
};
const initial = {
  existing: { available: true, grants: [] } as Existing,
  topics: [] as Topic[],
  users: [] as User[],
  rules: [] as Rule[],
  apps: [] as Integration[],
  history: [] as Log[],
  audit: [] as Log[],
  stats: {} as Record<string, number>,
};
const describe = (err: unknown) =>
  err instanceof Error && err.name === "Error"
    ? err.message
    : "Serviço indisponível. Tente novamente.";

export default function Console({
  reader,
  token,
  onMobile,
  expectedServer,
  logout,
  children,
}: {
  token: string;
  expectedServer?: string;
  reader?: string;
  onMobile?: (mobile?: MobileAccount) => void;
  logout: (reason: string) => void;
  children: ReactNode;
}) {
  const [mobile, setMobile] = useState<MobileAccount | null>();
  useEffect(() => onMobile?.(mobile ?? undefined), [mobile, onMobile]);
  const [profile, setProfile] = useState<Profile>();
  const [page, setPage] = useState(0);
  const [data, setData] = useState(initial);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Partial<Topic> & { user?: User }>();
  const [scope, setScope] = useState<{ user?: User; topic?: Topic }>({});
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [secret, setSecret] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [audit, setAudit] = useState(false);
  const [controller] = useState(() => new AbortController());
  const call: Call = async (path, method = "GET", body) => {
    const response = await fetch(api + path, {
      method,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify(body),
    });
    if (response.status === 401) logout("Sua sessão expirou. Entre novamente.");
    if (path === "mobile-test" && response.status === 404) return undefined;
    const result = await response.json();
    if (!response.ok)
      throw Error(
        [
          result.message || "Falha na operação.",
          result.action || "Confira os dados e tente novamente.",
        ].join(" "),
      );
    return result;
  };
  async function load() {
    setMobile(undefined);
    const me = await call<Profile>("me/topics");
    if (expectedServer && me.server !== expectedServer) {
      logout(
        "Servidor incompatível com este ambiente. Confira o endereço com o administrador.",
      );
      return;
    }
    setProfile(me);
    if (!me.admin) {
      setPage(6);
      setEditing(undefined);
      setChanges({});
      setScope({});
      setData(initial);
      return;
    }
    const topics = await call<Topic[]>("topics");
    const [users, rules, apps, history, audit, stats, existing, account] =
      await Promise.all([
        call<User[]>("users"),
        call<Rule[]>("permissions"),
        call<Integration[]>("applications"),
        call<Log[]>("history"),
        call<Log[]>("audit"),
        call<Record<string, number>>("dashboard"),
        call<Existing>("permissions/existing"),
        loadMobileAccount(call),
      ]);
    if (expectedServer && account && account.server !== expectedServer) {
      logout(
        "Servidor incompatível com este ambiente. Confira o endereço com o administrador.",
      );
      return;
    }
    setMobile(account);
    setData({ topics, users, rules, apps, history, audit, stats, existing });
  }
  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNote("");
    setSecret("");
    try {
      await action();
    } catch (err) {
      setError(describe(err));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void run(load);
    return () => controller.abort();
  }, []);
  function navigate(i: number, filter: typeof scope = {}) {
    setScope(filter);
    if (i === 0) void run(load);
    setPage(i);
    setEditing(undefined);
    setQuery("");
    setSecret("");
    setError("");
    setNote("");
    setChanges({});
  }
  function save(
    path: string,
    method: string,
    body?: unknown,
    form?: HTMLFormElement,
  ) {
    return run(async () => {
      const result = await call<{
        key?: string;
        invite?: string;
        pending?: number;
      }>(path, method, body);
      if (result.invite)
        setSecret(location.origin + "/notifications/#convite=" + result.invite);
      if (result.key) setSecret(result.key);
      form?.reset();
      setChanges({});
      setEditing(undefined);
      setNote(
        path === "notifications"
          ? "[LOG] Publicação aceita pelo ntfy. Confira o recebimento no dispositivo."
          : "[LOG] Alteração registrada. Confira os dados atualizados.",
      );
      await load();
    });
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fields = new FormData(form);
    const values = Object.fromEntries(fields);
    if (page === 1)
      void save(
        editing?.topic ? "topics/" + editing.topic : "topics",
        editing?.topic ? "PUT" : "POST",
        {
          ...values,
          priority: Number(values.priority),
          active: fields.has("active"),
        },
        form,
      );
    if (page === 2)
      void save(
        editing?.user ? "users/" + editing.user.id : "users",
        editing?.user ? "PUT" : "POST",
        {
          ...values,
          admin: fields.has("admin"),
          ...(editing?.user && { active: fields.has("active") }),
        },
        form,
      );
    if (page === 4)
      void save(
        "applications",
        "POST",
        { name: values.name, topics: fields.getAll("topics") },
        form,
      );
  }
  const { topics, users, rules, apps, history, stats } = data;
  const scopedTopics = topics.filter(
    (t) => !scope.topic || t.topic === scope.topic.topic,
  );
  const scopedUsers = users.filter(
    (u) => !scope.user || u.id === scope.user.id,
  );
  const matches = (...parts: string[]) =>
    parts.join(" ").toLowerCase().includes(query.trim().toLowerCase());
  const send = (topic: string) =>
    save("notifications", "POST", {
      topic,
      title: "Teste de entrega",
      message: "Confirme o recebimento no dispositivo.",
    });
  const pending = rules.filter((r) => r.failed || r.applied !== r.desired);
  const logs = page === 5 && audit ? data.audit : history;
  const changed = Object.entries(changes).map(([key, access]) => {
    const [member, topic] = key.split("/");
    return { member, topic, access };
  });
  const status = (active: boolean) => (active ? "Ativo" : "Inativo");
  const noRows = <p className="empty">Nenhum registro encontrado.</p>;
  return (
    <div className="console">
      <style>{consoleStyles}</style>
      <nav aria-label="Central de notificações">
        {(profile?.admin ? [0, 6, 1, 2, 3, 4, 5, 7] : [6]).map((index) => {
          const [title, Icon] = nav[index];
          return (
            <button
              key={title}
              className="quiet"
              disabled={busy}
              aria-current={page === index ? "page" : undefined}
              onClick={() => navigate(index)}
            >
              <Icon size={18} />
              {title}
              {index === 3 && pending.length > 0 && (
                <span aria-hidden="true" className="pending-count">
                  {pending.length}
                </span>
              )}
            </button>
          );
        })}
      </nav>
      <div className="desk" aria-busy={busy}>
        <div className="actions">
          <h1>{profile ? nav[page][0] : "Central de notificações"}</h1>
          <button className="quiet" disabled={busy} onClick={() => run(load)}>
            <RefreshCw size={16} />
            Atualizar
          </button>
        </div>
        {error && (
          <p role="alert">
            {error.startsWith("[") ? error : "[ERRO] " + error}
          </p>
        )}
        {note && <p role="status">{note}</p>}
        {secret && (
          <section className="reveal">
            <strong>
              {page === 2
                ? "Convite privado válido por 24 horas"
                : "Credencial privada"}
            </strong>
            <p>Copie agora e guarde em local seguro.</p>
            <code>{secret}</code>
            <button className="quiet" onClick={() => setSecret("")}>
              Ocultar
            </button>
          </section>
        )}
        {profile?.admin && pending.length > 0 && (
          <div
            className="pending"
            role={pending.some((r) => r.failed) ? "alert" : "status"}
          >
            <div>
              {pending.some((r) => r.failed) ? "[ERRO] " : "[AVISO] "}
              {stats.urgent > 0 && <strong>Revogação não confirmada. </strong>}
              {pending.length === 1
                ? "Uma permissão aguarda sincronização."
                : pending.length + " permissões aguardando sincronização."}{" "}
              Aguarde ou selecione Sincronizar.
            </div>
            <button
              disabled={busy}
              onClick={() => save("permissions/sync", "POST")}
            >
              Sincronizar
            </button>
          </div>
        )}
        {profile && (
          <fieldset disabled={busy} className="surface">
            {page > 0 && page < 7 && (
              <div className="tools">
                <label className="search">
                  <Search size={16} />
                  <input
                    aria-label="Pesquisar"
                    placeholder="Pesquisar"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </label>
                {[1, 2, 4].includes(page) && (
                  <button onClick={() => setEditing(editing ? undefined : {})}>
                    <Plus size={17} />
                    {editing
                      ? "Cancelar"
                      : page === 1
                        ? "Novo tópico"
                        : page === 2
                          ? "Convidar pessoa"
                          : "Nova aplicação"}
                  </button>
                )}
                {page === 5 && (
                  <button className="quiet" onClick={() => setAudit(!audit)}>
                    {audit ? "Ver envios" : "Ver auditoria"}
                  </button>
                )}
              </div>
            )}
            {page === 0 && (
              <>
                {profile.admin && mobile && (
                  <MobileTest reader={reader} account={mobile} call={call} />
                )}
                {mobile === null && (
                  <p role="alert">
                    [AVISO] Teste de entrega no celular indisponível. Selecione
                    Atualizar para tentar novamente.
                  </p>
                )}
                <div className="numbers">
                  {[
                    ["topics", "Tópicos ativos"],
                    ["users", "Usuários ativos"],
                    ["sent", "Envios aceitos"],
                    ["errors", "Falhas"],
                  ].map(([key, label]) => (
                    <div key={key}>
                      {label}
                      <strong>{stats[key]}</strong>
                    </div>
                  ))}
                </div>
                <div className="actions">
                  <h2>Envios recentes</h2>
                  <button className="quiet" onClick={() => navigate(5)}>
                    Ver histórico
                    <ChevronRight size={16} />
                  </button>
                </div>
              </>
            )}
            {editing && (
              <form
                key={editing.user?.id || editing.topic || page}
                className="editor"
                onSubmit={submit}
              >
                <label>
                  Nome
                  <input
                    name="name"
                    required
                    maxLength={90}
                    defaultValue={editing.name}
                  />
                </label>
                {page === 1 && (
                  <>
                    {editing.topic ? (
                      <small>Identificador fixo · {editing.topic}</small>
                    ) : (
                      <label>
                        Identificador
                        <input
                          name="topic"
                          required
                          maxLength={64}
                          pattern="[A-Za-z0-9_\-]+"
                        />
                      </label>
                    )}
                    <label>
                      Descrição
                      <input
                        name="description"
                        maxLength={400}
                        defaultValue={editing.description}
                      />
                    </label>
                    <label>
                      Prioridade
                      <select
                        name="priority"
                        defaultValue={editing.priority || 3}
                      >
                        {["Mínima", "Baixa", "Normal", "Alta", "Urgente"].map(
                          (item, i) => (
                            <option key={item} value={i + 1}>
                              {item}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                    <label className="check">
                      <input
                        name="active"
                        type="checkbox"
                        defaultChecked={editing.active ?? true}
                      />
                      Ativo
                    </label>
                  </>
                )}
                {page === 2 && (
                  <>
                    <label>
                      E-mail
                      <input
                        name="email"
                        type="email"
                        required
                        defaultValue={editing.user?.email}
                        disabled={!!editing.user}
                      />
                      {editing.user && (
                        <small>O e-mail identifica a conta de acesso.</small>
                      )}
                    </label>
                    <label className="check">
                      <input
                        name="admin"
                        type="checkbox"
                        defaultChecked={editing.user?.admin}
                      />
                      Administrador
                    </label>
                    {editing.user && (
                      <label className="check">
                        <input
                          type="checkbox"
                          name="active"
                          defaultChecked={editing.user.active}
                        />
                        Ativo
                      </label>
                    )}
                  </>
                )}
                {page === 4 && (
                  <label>
                    Tópicos autorizados
                    <select name="topics" multiple required>
                      {topics
                        .filter((t) => t.active)
                        .map((t) => (
                          <option key={t.topic} value={t.topic}>
                            {t.name}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <button>
                  {page === 1
                    ? "Salvar tópico"
                    : page === 2
                      ? editing.user
                        ? "Salvar usuário"
                        : "Gerar convite"
                      : "Gerar chave"}
                </button>
              </form>
            )}
            {page === 1 && (
              <div className="listing">
                {topics
                  .filter((t) => matches(t.topic, t.name, t.description))
                  .map((t) => (
                    <article key={t.topic}>
                      <div>
                        <strong>{t.name}</strong>
                        <small>
                          {t.topic} · {status(t.active)} · Prioridade{" "}
                          {t.priority}
                        </small>
                        <details>
                          <summary>Detalhes de {t.name}</summary>
                          <p>{t.description || "Sem descrição."}</p>
                          <small>
                            {t.managed
                              ? "Gerenciado no painel"
                              : "Reservado para integração"}
                          </small>
                          <ul>
                            {users.map((u) => {
                              const link = rules.find(
                                (r) =>
                                  r.topic === t.topic && r.principal === u.id,
                              );
                              return (
                                link?.access &&
                                link.access !== "deny" && (
                                  <li key={u.id}>
                                    {u.name} · {levels[link.access]}
                                  </li>
                                )
                              );
                            })}
                          </ul>
                        </details>
                      </div>
                      <div>
                        <button
                          className="quiet"
                          onClick={() => navigate(3, { topic: t })}
                        >
                          Vincular usuários
                        </button>
                        <button className="quiet" onClick={() => setEditing(t)}>
                          Editar
                        </button>
                        {t.active && (
                          <button
                            className="quiet"
                            onClick={() => send(t.topic)}
                          >
                            Testar
                          </button>
                        )}
                        {t.managed && (
                          <button
                            className="quiet"
                            onClick={() => {
                              if (
                                confirm(
                                  (t.active ? "Desativar" : "Reativar") +
                                    " o tópico " +
                                    t.name +
                                    "?",
                                )
                              )
                                void save("topics/" + t.topic, "PUT", {
                                  name: t.name,
                                  description: t.description,
                                  priority: t.priority,
                                  active: !t.active,
                                });
                            }}
                          >
                            {t.active ? "Desativar" : "Reativar"}
                          </button>
                        )}
                        {t.managed && (
                          <button
                            className="quiet danger"
                            onClick={() =>
                              confirm(
                                "Excluir o tópico e revogar as permissões?",
                              ) && save("topics/" + t.topic, "DELETE")
                            }
                          >
                            Excluir
                          </button>
                        )}
                      </div>
                    </article>
                  ))}
              </div>
            )}
            {page === 2 && (
              <div className="listing">
                {users.map(
                  (u) =>
                    matches(u.name, u.email) && (
                      <article key={u.id}>
                        <div>
                          <strong>{u.name}</strong>
                          <small>{u.email}</small>
                          {u.active && u.expires
                            ? "Convite pendente"
                            : status(u.active)}{" "}
                          · {u.admin ? "Administrador" : "Usuário"}
                          <details>
                            <summary>Detalhes de {u.name}</summary>
                            <small>Identificador · {u.id}</small>
                            {u.expires && (
                              <small>
                                Validade do convite ·{" "}
                                {new Date(u.expires * 1000).toLocaleString(
                                  "pt-BR",
                                )}
                              </small>
                            )}
                            <ul>
                              {topics.map((t) => {
                                const link = rules.find(
                                  (r) =>
                                    r.topic === t.topic && r.principal === u.id,
                                );
                                return (
                                  link?.access &&
                                  link.access !== "deny" && (
                                    <li key={t.topic}>
                                      {t.name} · {levels[link.access]}
                                    </li>
                                  )
                                );
                              })}
                            </ul>
                          </details>
                        </div>
                        <div>
                          <button
                            className="quiet"
                            onClick={() =>
                              setEditing({ name: u.name, user: u })
                            }
                          >
                            Editar
                          </button>
                          <button
                            className="quiet"
                            onClick={() => navigate(3, { user: u })}
                          >
                            Vincular tópicos
                          </button>
                          {u.expires && u.active && (
                            <button
                              className="quiet"
                              onClick={() =>
                                save("users/" + u.id + "/invite", "POST")
                              }
                            >
                              Renovar convite
                            </button>
                          )}
                          <button
                            className="quiet"
                            onClick={() =>
                              confirm(
                                "Alterar perfil administrativo de " +
                                  u.name +
                                  "?",
                              ) &&
                              save("users/" + u.id, "PUT", {
                                admin: !u.admin,
                                active: u.active,
                              })
                            }
                          >
                            {u.admin
                              ? "Retirar administração"
                              : "Tornar administrador"}
                          </button>
                          <button
                            className="quiet"
                            onClick={() =>
                              confirm("Alterar acesso de " + u.name + "?") &&
                              save("users/" + u.id, "PUT", {
                                admin: u.admin,
                                active: !u.active,
                              })
                            }
                          >
                            {u.active ? "Desativar" : "Ativar"}
                          </button>
                        </div>
                      </article>
                    ),
                )}
              </div>
            )}
            {page === 3 && (
              <>
                <div className="actions">
                  <h2>
                    {scope.user
                      ? "Tópicos de " + scope.user.name
                      : scope.topic
                        ? "Usuários de " + scope.topic.name
                        : "Vínculos entre usuários e tópicos"}
                  </h2>
                  {(scope.user || scope.topic) && (
                    <button className="quiet" onClick={() => setScope({})}>
                      Ver todos os vínculos
                    </button>
                  )}
                </div>
                <p>
                  Selecione um nível de acesso ou escolha “Sem acesso” para
                  remover o vínculo. As permissões ficam suspensas enquanto o
                  usuário ou o tópico estiver inativo.
                </p>
                <div className="scroll matrix">
                  <table>
                    <thead>
                      <tr>
                        <th>Pessoa</th>
                        {scopedTopics.map((t) => (
                          <th key={t.topic}>{t.name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {scopedUsers
                        .filter((u) => matches(u.email, u.name))
                        .map((u) => (
                          <tr key={u.id}>
                            <th>
                              {u.name}
                              <small>{u.email}</small>
                            </th>
                            {scopedTopics.map((t) => {
                              const key = u.id + "/" + t.topic;
                              const rule = rules.find(
                                (r) =>
                                  r.principal === u.id && r.topic === t.topic,
                              );
                              return (
                                <td key={key} data-topic={t.name}>
                                  <select
                                    aria-label={u.name + " · " + t.name}
                                    value={
                                      changes[key] ?? rule?.access ?? "deny"
                                    }
                                    onChange={(e) =>
                                      setChanges({
                                        ...changes,
                                        [key]: e.target.value,
                                      })
                                    }
                                  >
                                    {Object.entries(levels).map(
                                      ([value, label]) => (
                                        <option key={value} value={value}>
                                          {label}
                                        </option>
                                      ),
                                    )}
                                  </select>
                                  {rule && (
                                    <small>
                                      {rule.failed
                                        ? "Falhou"
                                        : rule.applied !== rule.desired
                                          ? "Pendente"
                                          : "Efetivo · " + levels[rule.applied]}
                                    </small>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>
                <button
                  disabled={!changed.length}
                  onClick={() =>
                    confirm(
                      "Salvar " + changed.length + " alterações de acesso?",
                    ) && save("permissions", "PUT", changed)
                  }
                >
                  Salvar permissões ({changed.length})
                </button>
                {!data.existing.available ? (
                  <p role="alert">
                    [AVISO] Permissões externas do ntfy indisponíveis. Atualize
                    o painel.
                  </p>
                ) : (
                  data.existing.grants.length > 0 && (
                    <details>
                      <summary>
                        Contas externas do ntfy · somente consulta
                      </summary>
                      <div className="listing">
                        {data.existing.grants.map((g) => (
                          <article key={g.principal + "/" + g.topic}>
                            <strong>{g.principal}</strong>
                            <span>
                              {g.topic} · {levels[g.access] || g.access}
                            </span>
                          </article>
                        ))}
                      </div>
                    </details>
                  )
                )}
              </>
            )}
            {page === 4 && (
              <div className="listing">
                {apps
                  .filter((a) => matches(a.name, a.topic))
                  .map((a) => (
                    <article key={a.id + a.topic}>
                      <div>
                        <strong>{a.name}</strong>
                        <small>
                          {a.topic} · {status(a.active)}
                        </small>
                      </div>
                      {a.active && (
                        <button
                          className="quiet danger"
                          onClick={() =>
                            confirm(
                              "Revogar a chave desta aplicação em todos os tópicos?",
                            ) && save("applications/" + a.id, "DELETE")
                          }
                        >
                          Revogar chave
                        </button>
                      )}
                    </article>
                  ))}
              </div>
            )}
            {(page === 0 || page === 5) && (
              <div
                className="scroll"
                tabIndex={0}
                role="region"
                aria-label="Histórico de atividades"
              >
                <table>
                  <thead>
                    <tr>
                      {[
                        "Horário",
                        "Origem",
                        "Ação",
                        "Destino",
                        "Resultado",
                      ].map((t) => (
                        <th key={t}>{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {logs
                      .filter((l) =>
                        matches(l.actor, l.action, l.target, l.result),
                      )
                      .slice(0, page === 0 ? 6 : 200)
                      .map((l) => (
                        <tr key={l.id}>
                          <td>
                            {new Date(l.at * 1000).toLocaleString("pt-BR")}
                          </td>
                          <td>{l.actor}</td>
                          <td>{l.action}</td>
                          <td>{l.target}</td>
                          <td>
                            {l.result === "SENT"
                              ? "Aceito pelo ntfy"
                              : l.result}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                {!logs.length && noRows}
              </div>
            )}
            {page === 0 && profile.admin && (
              <MobileGuide
                authenticated
                server={profile.server}
                panelAccount={!!mobile || !!expectedServer}
              />
            )}
            {page === 6 && (
              <>
                <p>
                  No iPhone ou Android, abra o QR Code do tópico. O leitor web
                  já traz o servidor {profile.server} e o tópico. Use a
                  credencial do dispositivo para conectar.
                </p>
                {profile.topics.length ? (
                  <button
                    className="quiet"
                    onClick={() =>
                      run(async () => {
                        const credential = await call<{
                          username: string;
                          password: string;
                        }>("me/device", "POST");
                        setSecret(
                          credential.username + " / " + credential.password,
                        );
                      })
                    }
                  >
                    Consultar credencial do dispositivo
                  </button>
                ) : (
                  noRows
                )}
                <div className="listing">
                  {profile.topics
                    .filter((t) => matches(t.name, t.topic))
                    .map((t) => (
                      <article key={t.topic}>
                        <div>
                          <strong>{t.name}</strong>
                          <small>
                            {t.topic} · {levels[t.access]}
                          </small>
                          <details>
                            <summary>Detalhes de {t.name}</summary>
                            <p>{t.description || "Sem descrição."}</p>
                            <small>Prioridade · {t.priority}</small>
                            <small>Servidor · {profile.server}</small>
                          </details>
                        </div>
                        {t.access !== "read-only" && (
                          <button
                            className="quiet"
                            onClick={() => send(t.topic)}
                          >
                            Enviar teste
                          </button>
                        )}
                        {t.access !== "write-only" && (
                          <a
                            href={pushLink(profile.server, t.topic, reader)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={"Abrir leitor para " + t.name}
                          >
                            <QRCodeSVG
                              title={"Assinar " + t.name}
                              size={148}
                              marginSize={4}
                              value={pushLink(profile.server, t.topic, reader)}
                            />
                          </a>
                        )}
                      </article>
                    ))}
                </div>
              </>
            )}
          </fieldset>
        )}
        {profile?.admin && page === 7 && children}
      </div>
    </div>
  );
}
