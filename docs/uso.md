[Private Subscriber](../README.md) / Guia do usuário

# Usar a Caixa Privada

Você precisa do endereço HTTPS fornecido pelo administrador, de um aparelho com bloqueio de tela e de acesso à internet. Tenha o terminal de administração por perto ou combine a vinculação com a pessoa responsável. Peça o código **depois de instalar o app**, pois ele vence rapidamente.

## Instalar

| Aparelho | O que fazer |
| --- | --- |
| iPhone ou iPad | Abra o endereço no Safari. Toque em **Compartilhar** e depois em **Adicionar à Tela de Início**. |
| Android | Abra o endereço no Chrome. Toque em **Instalar** no app ou em **Instalar aplicativo** no menu do navegador. |

Abra pelo ícone com o sino verde. O nome sugerido na instalação é **Private Messagens**. Em instalações antigas, o sistema pode conservar o nome anterior no ícone. Evite remover o app ou limpar os dados do site, pois você pode perder as chaves de leitura. Confira o domínio informado pelo administrador antes de inserir qualquer código.

## Desbloquear o aplicativo

<p align="center">
  <a href="imagens/aba.png"><img src="imagens/aba.png" width="32%" alt="Orientação de instalação ao abrir em aba"></a>
  <a href="imagens/permissao.png"><img src="imagens/permissao.png" width="32%" alt="Liberação da câmera nas configurações do site"></a>
  <a href="imagens/chave.png"><img src="imagens/chave.png" width="32%" alt="Nova tentativa com a chave de acesso"></a>
</p>

1. **Abra pelo ícone.** A aba do navegador mostra as instruções de instalação. Mesmo que o app já esteja instalado, abra a versão da tela inicial.
2. **Permita o uso da câmera.** O app consulta a permissão. Quando o navegador exige uma verificação com vídeo, o app libera a câmera assim que termina a verificação. Se negar o acesso, autorize a câmera nas configurações e toque em **Verificar câmera**.
3. **Use a passkey.** Após liberar a câmera, confirme a criação da chave do aplicativo com a biometria ou o PIN. Se o sistema exigir um toque, use **Criar chave de acesso**. Quem já vinculou um Provider usa a chave existente. Solicite o convite para [vincular o aparelho](#vincular-o-aparelho) depois dessa etapa. A caixa só fica disponível após a aprovação. Nas próximas aberturas, confirme a identidade com o método oferecido pelo aparelho, como biometria ou PIN. Se cancelar, toque em **Desbloquear**.

A sessão dura até **15 minutos**. Durante esse período, você pode ler outras mensagens e ativar os avisos sem repetir a autenticação. A mesma passkey abre todos os Providers vinculados. Se uma conexão falhar, toque em **Reconectar** para tentar de novo durante a sessão. Se o primeiro servidor falhar antes da abertura, escolha **Desbloquear via** outro servidor disponível.

Use **Bloquear** ao terminar. A sessão também termina ao fechar ou recarregar o app, após um minuto em segundo plano ou se o app detectar que a permissão da câmera foi retirada. Uma saída breve oculta a mensagem imediatamente e preserva a sessão dentro desses limites.

Se o operador revogou o vínculo, use **Remover vínculo revogado** na tela de acesso e solicite um novo convite. Cancelar uma autenticação não apaga a chave.

## Navegar pelo menu inferior

<p align="center">
  <a href="imagens/providers.png"><img src="imagens/providers.png" width="40%" alt="Providers com dois servidores e o identificador do vínculo selecionado"></a>
  <a href="imagens/caixa.png"><img src="imagens/caixa.png" width="40%" alt="Topics com a lista de tópicos, inclusive um sem mensagens"></a>
</p>

- **Providers** lista os servidores cadastrados neste aparelho. O endereço marcado com ✓ indica de qual servidor são a chave e o identificador exibidos abaixo. Se você usava a versão anterior, seu vínculo continua disponível.
- **Câmera** lê o endereço de um servidor autorizado ou o convite de vinculação. Ler novamente o QR de um servidor cadastrado seleciona o endereço e preserva a chave.
- **Topics** reúne os tópicos de todos os servidores aprovados. Cada grupo mostra o endereço de origem e a quantidade de mensagens por tópico. Na imagem, os dois tópicos chamados `deploy` pertencem a servidores diferentes. O endereço também aparece ao abrir a mensagem.

## Adicionar outro servidor

1. Toque na câmera central e leia o QR Code público fornecido pelo operador do novo servidor. Confira o endereço em **Providers**.
2. Com o novo endereço selecionado, leia o convite do terminal desse servidor. Toque em **Vincular Provider**. A passkey do aplicativo já está ativa. Confira o novo identificador e peça a aprovação nesse terminal.
3. Abra **Topics**. Não é preciso trocar de servidor para consultar as caixas. Se um deles ficar indisponível, os demais continuam acessíveis e o app repete a consulta automaticamente.

Se uma caixa antiga usava outra passkey, o app preserva o vínculo e sinaliza a incompatibilidade. Antes de remover o vínculo, consulte as mensagens pendentes com a chave antiga e combine a revogação com o operador. A remoção da chave local impede recuperar essas mensagens. Depois, peça outro convite para vincular a caixa com a passkey do app. Uma instalação com apenas um servidor mantém a chave atual.

Trocar a seleção em **Providers** limpa o convite em digitação. Sair de **Topics** ou abrir a câmera oculta a mensagem aberta. Se o app recusar um QR, confira o endereço e peça ao operador que verifique se o servidor está autorizado nesta instalação.

## Vincular o aparelho

<p align="center">
  <a href="imagens/vincular.png"><img src="imagens/vincular.png" width="40%" alt="Campo Código do terminal, botão Criar chave de acesso e câmera"></a>
  <a href="imagens/aprovar.png"><img src="imagens/aprovar.png" width="40%" alt="Tela de aprovação com oito grupos de caracteres de um aparelho fictício"></a>
</p>

Para usar o Private Topic, [configure o servidor automaticamente](https://private-subscriber.aneety.com/?provider=https://private-topic.aneety.com/) ou leia o [QR Code público](https://github.com/Malnati/private-topic#readme) com a câmera do app. Confira se aparece **Servidor configurado: https://private-topic.aneety.com**. Se o link abrir no navegador e você usar o app instalado, leia o QR Code dentro do app. O convite privado continua obrigatório.

1. Gere ou solicite um código de vinculação no terminal privado. Em até **60 segundos**, toque na câmera e leia o QR Code. Também é possível digitar os 32 caracteres em **Código do terminal**.
2. Toque em **Vincular Provider**. O app reutiliza a autenticação de abertura.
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

Com a caixa desbloqueada, toque na linha da mensagem para abrir. Para **copiar**, toque no ícone de duas folhas e aguarde **Mensagem copiada**. Para **excluir**, toque na lixeira vermelha. O texto some imediatamente. Verifique se aparece **Mensagem excluída**. Se aparecer **Exclusão não confirmada**, consulte a caixa novamente.

> [!WARNING]
> Ocultar o texto não confirma a exclusão no servidor. A cópia também pode permanecer na área de transferência do aparelho. Evite copiar dados sensíveis para aparelhos compartilhados.

## Avisos

A seção **Avisos** informa o estado das notificações do servidor padrão. As caixas adicionais são atualizadas enquanto o aplicativo está aberto. Autorize quando o sistema pedir. A notificação diz que há nova atividade, sem incluir o corpo da mensagem. Toque nela para abrir a caixa.

Se preferir, recuse a permissão e consulte o app manualmente. No iPhone, abra o aplicativo pelo ícone da tela de início. Se mudar de ideia, ajuste a permissão nas configurações do aparelho e reabra o app.

## Trocar ou perder o aparelho

- **Com o aparelho em mãos**, peça primeiro a revogação do identificador no terminal. Depois, toque em **Remover vínculo revogado** ao abrir o app. Se o vínculo ainda estiver acessível em **Providers**, selecione o endereço correto, toque em **Remover deste aparelho** e confirme. A remoção afeta apenas o servidor selecionado. Para trocar de aparelho, faça uma nova vinculação no destino.
- **Se perdeu o aparelho**, solicite a revogação imediatamente ao administrador. A remoção local da chave e a revogação no servidor são operações distintas.

## Problemas frequentes

| Sintoma | Como proceder |
| --- | --- |
| A câmera não abre | Autorize a câmera para o site, feche outros apps que a utilizem e toque em **Verificar câmera**. A permissão é obrigatória mesmo ao digitar o convite. |
| O código sumiu | O aplicativo limpa o campo após o prazo ou ao sair da tela. Gere um novo código e mantenha a tela aberta. |
| A caixa ainda não apareceu | Confira a aprovação e os oito grupos no terminal. Se o vínculo venceu, peça orientação ao administrador antes de remover a chave local. |
| A caixa está indisponível | Confira a conexão e aguarde a próxima atualização com o app aberto. Evite limpar os dados do site, pois isso pode apagar o vínculo local. |
| Recursos de segurança indisponíveis | Confira o endereço HTTPS, o bloqueio de tela e a permissão de armazenamento. Abra o aplicativo instalado pelo ícone da tela inicial. |
| O texto sumiu ao trocar de aplicativo | Esse é o comportamento esperado. Consulte a lista para saber se a entrega continua disponível. |

Se precisar de suporte, informe o navegador, o sistema operacional, o horário e o aviso exibido. Oculte códigos, identificadores e mensagens em qualquer captura.

[Voltar à apresentação](../README.md) · [Guia de operação](devops.md)
