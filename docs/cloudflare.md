[Private Subscriber](../README.md) / [Documentação](README.md) / Cloudflare

# Publicar o leitor em Cloudflare Workers

O Worker deste projeto serve o PWA e conecta `/reader.json` e `/vault/*` ao [Private Topic](https://github.com/Malnati/private-topic). Cada projeto tem seu repositório, build e versão. Você pode publicar os Workers em qualquer ordem. Até configurar o leitor, a página inicial mostra instruções e a API responde com HTTP 503.

## Escolha os endereços

Use a mesma conta Cloudflare nos dois projetos. Substitua `sua-conta` pelo subdomínio da conta ou escolha domínios próprios antes de cadastrar passkeys.

| Projeto | Nome do Worker | Origem de exemplo |
| --- | --- | --- |
| Private Subscriber | `private-topic-reader` | `https://private-topic-reader.sua-conta.workers.dev` |
| Private Topic | `private-topic-api` | `https://private-topic-api.sua-conta.workers.dev` |

Reserve uma origem HTTPS exclusiva para o PWA. Alterar o domínio do leitor muda a origem WebAuthn e a caixa usada pelo backend. Use os valores sem caminho nem barra final. Para uma instalação existente na Aneety, consulte [a seção específica](#aneety).

## Instale pela interface

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https://github.com/Malnati/private-subscriber)

1. Selecione a conta e o nome do Worker do leitor. Se o formulário solicitar `TOPIC_ORIGIN`, informe a origem da API. O botão cria uma cópia no seu GitHub e publica o Worker com o PWA.
2. Confira o nome e o endereço definitivo do leitor em **Workers & Pages**. Se usar um domínio próprio, configure-o em **Settings → Domains & Routes**.
3. [Conecte o Reader](#conecte-o-reader) editando a cópia criada. O botão publica um único Worker. Os secrets ficam no Private Topic.

Se preferir [Use this template](https://github.com/Malnati/private-subscriber/generate), crie a sua cópia, ajuste o arquivo de configuração e conecte o repositório ao Workers Builds. Use a raiz do projeto, Node.js 24, instalação por npm e `npm run deploy` como comando de publicação. O PWA já está compilado.

## Use o template pela linha de comando

O Create Cloudflare 2.76.4 aceita templates remotos. A versão 3 encerrou esse comando. Para criar uma cópia local sem publicar, execute com Node.js 24 e Git.

```bash
npm create cloudflare@2.76.4 caixa-pwa -- --template github:Malnati/private-subscriber --no-deploy --no-agents
cd caixa-pwa
npm run dev
```

Se já clonou uma cópia do GitHub, execute `npm ci` na raiz dela e depois `npm run dev`. Confira a página de configuração local. O nome gerado pelo CLI pode ser o da pasta. Confira também as opções de observabilidade antes de publicar. Não registre tokens, códigos de convite, corpos ou cabeçalhos de sessão.

## Conecte o Reader

1. [Publique a API](https://github.com/Malnati/private-topic/blob/main/docs/template.md#3-publicar-a-api) com `READER_ORIGIN` igual à origem definitiva **do PWA**. Se a API já existe, confirme esse valor. Pule a implantação do leitor pelo repositório da API para que apenas este projeto publique o Worker do PWA.
2. Na sua cópia de [wrangler.jsonc](../wrangler.jsonc), mantenha `name` igual ao nome escolhido para o leitor. Substitua os campos `vars` e `services` pelos valores da sua conta, preservando `assets` e os demais campos. O campo `service` recebe o nome do Worker da API, mesmo quando existe um domínio próprio.

```json
{
  "vars": {
    "TOPIC_ORIGIN": "https://private-topic-api.sua-conta.workers.dev",
    "TOPIC_PROVIDERS": {}
  },
  "services": [
    { "binding": "READER", "service": "private-topic-api", "entrypoint": "Reader" }
  ]
}
```

3. Salve a alteração na branch conectada ao Workers Builds e confira o novo deploy. Para publicar localmente, use os comandos abaixo depois de configurar a conta.

```bash
npx wrangler login
npx wrangler whoami
npm run check:worker
npm run deploy
```

4. [Verifique o deploy](devops.md#verificar-o-deploy). Em `/reader.json`, confira se `origin` e `rpId` correspondem ao PWA e se `X-Private-Topic-Server` corresponde à API. Abra o PWA pelo ícone e teste o convite em homologação.

O binding dá acesso à entrada **Reader**. A URL pública da API identifica o Provider para o QR Code. O Worker só encaminha chamadas aos serviços vinculados. Não copie chaves, tokens ou arquivos do Private Topic para este repositório.

### Outros Providers

Cada API adicional precisa autorizar a mesma origem do PWA. Acrescente em `services` um objeto com um binding exclusivo como `READER_EQUIPE`, o nome do Worker correspondente e `entrypoint` igual a `Reader`. Adicione a associação em `vars.TOPIC_PROVIDERS`, por exemplo `{"https://equipe.example.org":"READER_EQUIPE"}`. Verifique o catálogo em `X-Private-Topic-Servers`. Um destino desconhecido retorna 403.

### Aneety

A configuração [wrangler.aneety.jsonc](../wrangler.aneety.jsonc) preserva os nomes `private-subscriber`, `private-topic` e a origem original, com `workers.dev` desativado. Antes de transferir a publicação para este projeto, compare os bindings e Providers da instalação ativa, preserve o domínio e interrompa a publicação do leitor pelo projeto anterior. Não recrie o backend.

```bash
npm ci
npm run check:worker -- --config wrangler.aneety.jsonc
npm run deploy -- --config wrangler.aneety.jsonc
```

## Atualizações e reversão

Uma cópia do template tem histórico próprio. Compare sua versão com as [releases](https://github.com/Malnati/private-subscriber/releases), aplique as mudanças na cópia preservando os bindings, nomes, origens e armazenamento e repita os testes. Em caso de falha, reverta o deploy do leitor em **Workers & Pages → Deployments** e corrija a branch conectada. Preserve o IndexedDB e confirme a compatibilidade do Reader.

## Catálogo Cloudflare

O template remoto funciona a partir deste repositório. Para inclusão no [catálogo oficial](https://github.com/cloudflare/templates/blob/main/CONTRIBUTING.md), use uma pasta `private-subscriber-template`, inclua os testes de navegador na suíte do catálogo e siga a revisão da Cloudflare para as URLs da imagem e do ícone. A publicação no painel depende da aprovação da Cloudflare.
