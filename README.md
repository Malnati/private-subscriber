<h1 align="center">
  <img src="docs/imagens/capa.svg" width="100%" alt="Private Subscriber — Caixa privada de notificações">
</h1>

<p align="center">
  <a href="docs/uso.md#instalar"><img src="docs/badges/pwa.svg" alt="Aplicativo PWA"></a>
  <a href="docs/uso.md#vincular-o-aparelho"><img src="docs/badges/passkey.svg" alt="Acesso por passkey"></a>
  <a href="docs/uso.md#avisos"><img src="docs/badges/push.svg" alt="Avisos via Web Push"></a>
  <a href="LICENSE"><img src="docs/badges/licenca.svg" alt="Licença MIT"></a>
</p>

<p align="center">
  <a href="docs/README.md"><strong>Documentação</strong></a> ·
  <a href="docs/uso.md"><strong>Guia do usuário</strong></a> ·
  <a href="docs/devops.md"><strong>Implantação e operação</strong></a> ·
  <a href="docs/devops.md#servir-com-caddy"><strong>Exemplo com Caddy</strong></a>
</p>

**Private Subscriber** reúne notificações por tópico em um aplicativo instalável. Na tela bloqueada, o aviso informa apenas que há atividade. Para ler a mensagem, abra a caixa e confirme sua identidade com a chave de acesso do aparelho.

<p align="center">
  <a href="https://private-subscriber.aneety.com/">
    <img src="docs/imagens/qr-code.svg" width="185" alt="QR Code para abrir o Private Subscriber"><br>
    <strong>private-subscriber.aneety.com</strong>
  </a>
</p>

## Do primeiro acesso à leitura

<p align="center">
  <a href="docs/imagens/vincular.png"><img src="docs/imagens/vincular.png" width="32%" alt="Vincular aparelho por código do terminal ou câmera"></a>
  <a href="docs/imagens/caixa.png"><img src="docs/imagens/caixa.png" width="32%" alt="Caixa com duas mensagens de dois servidores no tópico deploy"></a>
  <a href="docs/imagens/mensagem.png"><img src="docs/imagens/mensagem.png" width="32%" alt="Mensagem aberta com os botões Copiar e Excluir"></a>
</p>

*Capturas do PWA no Chromium com dados fictícios. Selecione uma imagem para ampliá-la.*

1. **Instale e abra pelo ícone.** No **Private Messagens**, autorize a câmera e [configure a passkey](docs/uso.md#desbloquear-o-aplicativo). Depois, peça um convite ao operador e aguarde a aprovação do aparelho.
2. **Desbloqueie a caixa.** Uma única passkey abre todos os Providers vinculados por até 15 minutos. Toque em **Bloquear** ao terminar.
3. **Abra uma mensagem em Topics.** Confira o prazo e a indicação de leitura única. O texto fica visível por até 30 segundos. Você pode copiá-lo ou solicitar a exclusão. Ao sair da tela, o app oculta o conteúdo.

Você pode [adicionar outros servidores autorizados por QR Code](docs/uso.md#adicionar-outro-servidor). **Providers** permite selecionar e vincular cada servidor. **Topics** reúne as mensagens por servidor e tópico, mesmo quando os nomes se repetem.

## Primeiros passos

| Quero… | Por onde começar |
| --- | --- |
| Instalar no celular | Peça o endereço HTTPS ao administrador e siga o [guia para iPhone e Android](docs/uso.md#instalar). |
| Trocar de aparelho ou resolver um problema | Consulte [revogação e recuperação](docs/uso.md#trocar-ou-perder-o-aparelho) e [problemas frequentes](docs/uso.md#problemas-frequentes). |
| Publicar a caixa | Confira os [pré-requisitos e as rotas](docs/devops.md#antes-de-publicar), depois [valide a instalação](docs/devops.md#verificar-o-deploy). |

## O que está neste repositório

[**frontend/standalone/push/**](frontend/standalone/push/) contém o PWA compilado, pronto para servir na raiz de um domínio dedicado. A publicação dos arquivos dispensa Node.js e uma etapa de compilação.

> [!IMPORTANT]
> Para vincular aparelhos e ler mensagens, a mesma origem deve fornecer `/reader.json` e uma API compatível em `/vault/`. O backend e o terminal de administração são externos a este repositório.

## Testes unitários

Com Node.js 24, execute `npm ci` e `npm run --silent coverage` na raiz do projeto. Consulte o [guia de testes](docs/testes.md) para interpretar a cobertura e acrescentar cenários.

## Licença

[MIT](LICENSE) para o projeto. O decodificador de QR Code inclui [jsQR 1.4.0](frontend/standalone/push/decoder.js), sob a licença Apache 2.0.
