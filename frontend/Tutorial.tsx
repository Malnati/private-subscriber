import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  CircleCheck,
  Download,
  Hash,
  KeyRound,
  LayoutDashboard,
  LockKeyhole,
  Mail,
  MailOpen,
  QrCode,
  RefreshCw,
  Send,
  Server,
  ShieldCheck,
  Smartphone,
  UserPlus,
  UserRound,
  X,
} from "lucide-react";

import type { MobileAccount } from "./MobileTest";

const tutorialSteps = (server: string) =>
  [
    {
      title: "Conheça o painel",
      art: [LayoutDashboard, "Painel", BellRing, "Alertas"],
      text: "No painel, o administrador gerencia tópicos, usuários e permissões. Vamos configurar o tópico Financeiro para que Ana receba alertas no celular.",
      hint: "No primeiro acesso, cadastre uma passkey pelo link do terminal. Se você recebeu um convite, vá à etapa 4.",
    },
    {
      title: "Crie o tópico Financeiro",
      art: [Hash, "Financeiro", CircleCheck, "Ativo"],
      text: "Como administrador, abra Tópicos e escolha Novo tópico. Use Financeiro no campo Nome e financeiro em Identificador.",
      hint: "Mantenha Ativo marcado e selecione Salvar tópico. O identificador é fixo e será usado no celular.",
    },
    {
      title: "Convide Ana",
      art: [UserPlus, "Ana", Mail, "Convite"],
      text: "Em Usuários, escolha Convidar pessoa. Informe o nome e o e-mail de Ana. Deixe Administrador desmarcado e selecione Gerar convite.",
      hint: "Envie o link em particular para Ana. Ela tem 24 horas para ativar a conta.",
    },
    {
      title: "Ative a conta",
      art: [MailOpen, "Convite", LockKeyhole, "Passkey"],
      text: "Ana abre o link em seu navegador, seleciona Ativar conta e confirma a criação da passkey no aparelho.",
      hint: "Essa passkey dá acesso ao painel. Ana consultará a senha do dispositivo na etapa 9.",
    },
    {
      title: "Associe Ana ao tópico",
      art: [UserRound, "Ana", Hash, "Financeiro"],
      text: "De volta ao painel do administrador, abra Permissões. Na linha de Ana, localize Financeiro e selecione Leitura.",
      hint: "Com esse nível de acesso, Ana pode receber os alertas do tópico sem poder publicar mensagens.",
    },
    {
      title: "Sincronize as permissões",
      art: [RefreshCw, "Sincronização", ShieldCheck, "Leitura"],
      text: "Selecione Salvar permissões e confirme a alteração. Confira se a permissão de Ana para Financeiro mostra Efetivo · Leitura.",
      hint: "Se o acesso estiver pendente, selecione Sincronizar e verifique o resultado antes de continuar.",
    },
    {
      title: "Instale o ntfy",
      art: [Download, "ntfy", Smartphone, "Celular"],
      text: "No celular de Ana, instale o ntfy pela Google Play no Android ou pela App Store no iPhone. Abra o aplicativo e permita as notificações.",
      hint: "Os links das lojas estão no guia de instalação da tela de login.",
    },
    {
      title: "Configure o servidor",
      art: [Smartphone, "ntfy", Server, "Servidor"],
      text: `No aplicativo, toque em + e selecione o servidor personalizado. Para o Financeiro, informe ${server}.`,
      hint: "Antes de entrar, confira se o endereço coincide com o exibido em Meus tópicos no painel de Ana.",
    },
    {
      title: "Consulte a credencial",
      art: [UserRound, "Ana", KeyRound, "Dispositivo"],
      text: "No painel de Ana, abra Meus tópicos e selecione Consultar credencial do dispositivo. Use o usuário e a senha exibidos apenas no ntfy.",
      hint: "Se a permissão acabou de mudar, selecione Atualizar. Se Financeiro ainda não aparecer, peça ao administrador que confira o acesso de leitura.",
    },
    {
      title: "Assine o tópico",
      art: [QrCode, "financeiro", Smartphone, "Assinatura"],
      text: "No ntfy, adicione uma conta no servidor com a credencial de Ana. No painel, selecione Ocultar. No aplicativo, digite financeiro e confirme a assinatura.",
      hint: "No Android e no iPhone, o QR Code em Meus tópicos abre o leitor web com servidor e tópico preenchidos.",
    },
    {
      title: "Confirme a notificação",
      art: [Send, "Financeiro", BellRing, "Alerta de Ana"],
      text: "O administrador abre Tópicos e seleciona Testar ao lado de Financeiro. Ana confirma se a mensagem chegou ao celular.",
      hint: "Se o alerta não chegar, confira o servidor, a assinatura, o acesso de leitura e a permissão de notificações do aparelho.",
    },
  ] as const;

export default function Tutorial({
  onClose,
  mobile,
  server,
}: {
  server?: string;
  onClose: () => void;
  mobile?: MobileAccount;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const steps = tutorialSteps(
    mobile?.server ?? server ?? "o endereço exibido em Meus tópicos",
  );
  const [index, setIndex] = useState(0);
  const {
    title,
    art: [From, source, To, destination],
    text,
    hint,
  } = steps[index];
  const last = index === steps.length - 1;
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      className="tutorial"
      aria-label="Tutorial de notificações"
    >
      <div className="tutorial-controls">
        <label>
          <span className="sr-only">Ir para a etapa</span>
          <select
            value={index}
            onChange={(event) => setIndex(Number(event.target.value))}
          >
            {steps.map((step, i) => (
              <option key={step.title} value={i}>
                {i + 1}. {step.title}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          className="quiet"
          onClick={() => dialog.current?.close()}
        >
          <X size={18} aria-hidden="true" />
          Fechar
        </button>
      </div>
      <progress
        value={index + 1}
        max={steps.length}
        aria-label="Progresso do tutorial"
      />
      <div aria-live="polite" aria-atomic="true">
        <div
          className="tutorial-art"
          key={title}
          role="img"
          aria-label={source + " → " + destination}
        >
          <span>
            <From aria-hidden="true" />
            {source}
          </span>
          <ArrowRight aria-hidden="true" />
          <span>
            <To aria-hidden="true" />
            {destination}
          </span>
        </div>
        <small>
          Etapa {index + 1} de {steps.length}
        </small>
        <h2>{title}</h2>
        {index === 0 && mobile?.ready ? (
          <>
            <p>
              No Dashboard, abra <strong>Teste de entrega no celular</strong>.
              Instale o ntfy, configure {mobile.server} e entre como{" "}
              {mobile.username} com a senha de <strong>Mostrar senha</strong>.
            </p>
            <p>
              Assine <strong>{mobile.topic}</strong>, selecione{" "}
              <strong>Enviar teste</strong> e confira o código no celular. A
              seguir, veja como criar um tópico para Ana.
            </p>
          </>
        ) : (
          <p>{text}</p>
        )}
        <p className="tutorial-hint">{hint}</p>
      </div>
      <div className="tutorial-controls">
        <button
          type="button"
          className="quiet"
          disabled={!index}
          onClick={() => setIndex(index - 1)}
        >
          <ArrowLeft size={16} aria-hidden="true" />
          Anterior
        </button>
        <button
          type="button"
          onClick={() => (last ? dialog.current?.close() : setIndex(index + 1))}
        >
          {last ? (
            <>
              Concluir
              <Check size={16} aria-hidden="true" />
            </>
          ) : (
            <>
              Próximo
              <ArrowRight size={16} aria-hidden="true" />
            </>
          )}
        </button>
      </div>
    </dialog>
  );
}
