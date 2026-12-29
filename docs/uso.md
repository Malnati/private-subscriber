[Private Subscriber](../README.md) / Guia do usuário

# Usar a Caixa Privada

Você precisa do endereço HTTPS fornecido pelo administrador, de um aparelho com bloqueio de tela e de acesso à internet. Tenha o terminal de administração por perto ou combine a vinculação com a pessoa responsável. Peça o código **depois de instalar o app**, pois ele vence rapidamente.

## Instalar

| Aparelho | O que fazer |
| --- | --- |
| iPhone ou iPad | Abra o endereço no Safari. Toque em **Compartilhar** e depois em **Adicionar à Tela de Início**. |
| Android | Abra o endereço no Chrome. Toque em **Instalar** no app ou em **Instalar aplicativo** no menu do navegador. |

Abra pelo ícone com o sino verde. Dependendo da tela, o nome exibido pode ser **Notifications**, **Notifications Admin** ou **Admin**. Confira o domínio informado pelo administrador antes de inserir qualquer código.

## Navegar pelo menu inferior

<p align="center">
  <a href="imagens/providers.png"><img src="imagens/providers.png" width="40%" alt="Providers com o servidor e o identificador do aparelho"></a>
  <a href="imagens/caixa.png"><img src="imagens/caixa.png" width="40%" alt="Topics com a lista de tópicos, inclusive um sem mensagens"></a>
</p>

- **Providers** mostra o servidor cadastrado por link ou QR Code. Se você vinculou o aparelho diretamente pelo convite, aparece o servidor padrão informado pelo app. A instalação atual aceita um servidor por vez.
- **Câmera** fica no centro da barra, nas duas telas. Use-a para ler o servidor ou o convite. Em um aparelho já vinculado, ler o QR do mesmo servidor abre Providers. Um novo convite não substitui a chave existente.
- **Topics** mostra os tópicos autorizados após a aprovação, inclusive os que têm zero mensagens. Ao sair da lista ou abrir a câmera, o app oculta a mensagem aberta.

Ao abrir o app pela primeira vez, você verá **Providers**. Depois de vincular o aparelho, o app abre em **Topics**.

## Vincular o aparelho

<p align="center">
  <a href="imagens/vincular.png"><img src="imagens/vincular.png" width="40%" alt="Campo Código do terminal, botão Criar chave de acesso e câmera"></a>
  <a href="imagens/aprovar.png"><img src="imagens/aprovar.png" width="40%" alt="Tela de aprovação com oito grupos de caracteres de um aparelho fictício"></a>
</p>

Para usar o Private Topic, [configure o servidor automaticamente](https://private-subscriber.aneety.com/?provider=https://private-topic.aneety.com/) ou leia o [QR Code público](https://github.com/Malnati/private-topic#readme) com a câmera do app. Confira se aparece **Servidor configurado: https://private-topic.aneety.com**. Se o link abrir no navegador e você usar o app instalado, leia o QR Code dentro do app. O convite privado continua obrigatório.

1. Gere ou solicite um código de vinculação no terminal privado. Em até **60 segundos**, toque na câmera e leia o QR Code. Também é possível digitar os 32 caracteres em **Código do terminal**.
2. Toque em **Criar chave de acesso** e siga a confirmação do aparelho. O sistema pode pedir biometria ou o PIN de desbloqueio.
3. Compare os **oito grupos** do identificador com os exibidos no terminal. Se algum grupo divergir, interrompa a operação.
4. Conclua a aprovação no terminal em até **cinco minutos**. Mantenha o aplicativo aberto. A caixa aparece quando o leitor recebe a confirmação.

O código de vinculação é temporário. Não o envie por chat, não compartilhe o QR Code do convite e nunca informe o PIN do aparelho ao administrador.

## Ler, copiar e excluir

<p align="center">
  <a href="imagens/caixa.png"><img src="imagens/caixa.png" width="40%" alt="Lista com horário, tópico e prazo de cada entrega"></a>
  <a href="imagens/mensagem.png"><img src="imagens/mensagem.png" width="40%" alt="Mensagem fictícia aberta, com ícone de cópia e lixeira"></a>
</p>

A caixa mostra a quantidade de mensagens e organiza as entregas por tópico. O prazo de cada mensagem começa no horário da publicação. O servidor fixa esse prazo no envio. Alterações posteriores no tópico e novas leituras não mudam o vencimento.

- **Leitura única · 2 min** indica um único resgate em toda a caixa em até dois minutos, como no teste administrativo.
- **Disponível por 24 h** permite reabrir a mensagem até 24 horas após o envio. Esse é o prazo inicial do tópico `private`.

Os prazos acima são exemplos. Se o servidor não informar a validade, a caixa exibe somente o modo de leitura.

O texto aberto permanece na tela por até **30 segundos** e desaparece antes disso se você mudar de janela ou aplicativo.

Para abrir, toque na linha da mensagem e confirme sua identidade. Para **copiar**, toque no ícone de duas folhas e aguarde **Mensagem copiada**. Para **excluir**, toque na lixeira vermelha. O texto some imediatamente. Verifique se aparece **Mensagem excluída**. Se aparecer **Exclusão não confirmada**, consulte a caixa novamente.

> [!WARNING]
> Ocultar o texto não confirma a exclusão no servidor. A cópia também pode permanecer na área de transferência do aparelho. Evite copiar dados sensíveis para aparelhos compartilhados.

## Avisos

A seção **Avisos** mostra se o aparelho pode receber notificações. Autorize quando o sistema pedir. A notificação diz que há nova atividade, sem incluir o corpo da mensagem. Toque nela para abrir a caixa.

Se preferir, recuse a permissão e consulte o app manualmente. No iPhone, abra o aplicativo pelo ícone da tela de início. Se mudar de ideia, ajuste a permissão nas configurações do aparelho e reabra o app.

## Trocar ou perder o aparelho

- **Com o aparelho em mãos**, peça primeiro a revogação do identificador no terminal. Depois, abra **Providers**, toque em **Remover deste aparelho** e confirme. Para trocar de aparelho, faça uma nova vinculação no destino.
- **Se perdeu o aparelho**, solicite a revogação imediatamente ao administrador. A remoção local da chave e a revogação no servidor são operações distintas.

## Problemas frequentes

| Sintoma | Como proceder |
| --- | --- |
| A câmera não abre | Autorize a câmera para o site, feche outros apps que a utilizem ou digite o código manualmente. |
| O código sumiu | O aplicativo limpa o campo após o prazo ou ao sair da tela. Gere um novo código e mantenha a tela aberta. |
| A caixa ainda não apareceu | Confira a aprovação e os oito grupos no terminal. Se o vínculo venceu, peça orientação ao administrador antes de remover a chave local. |
| A caixa está indisponível | Confira a conexão e aguarde a próxima atualização com o app aberto. Evite limpar os dados do site, pois isso pode apagar o vínculo local. |
| Recursos de segurança indisponíveis | Confira o endereço HTTPS, o bloqueio de tela e a permissão de armazenamento. Abra diretamente no navegador, fora de uma janela incorporada. |
| O texto sumiu ao trocar de aplicativo | Esse é o comportamento esperado. Consulte a lista para saber se a entrega continua disponível. |

Se precisar de suporte, informe o navegador, o sistema operacional, o horário e o aviso exibido. Oculte códigos, identificadores e mensagens em qualquer captura.

[Voltar à apresentação](../README.md) · [Guia de operação](devops.md)
