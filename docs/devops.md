[Private Subscriber](../README.md) / Implantação e operação

# Publicar a Caixa Privada

Para instalar na Cloudflare, siga o [guia do Worker independente](cloudflare.md). Para usar os arquivos prontos no seu servidor, consulte as [releases](releases.md).

O pacote em [`frontend/standalone/push/`](../frontend/standalone/push/) contém o cliente compilado. O exemplo usa Caddy 2 em Linux e uma API já provisionada na mesma máquina. Substitua `caixa.example.org` pelo domínio real. O repositório não fornece o servidor de mensagens, o terminal para aprovação de aparelhos ou chaves de produção.

## Antes de publicar

Reserve **uma origem HTTPS exclusiva**, com DNS e certificado válidos. O app registra `/sw.js` com escopo `/`, usa IndexedDB e limpa o armazenamento local e de sessão da origem na inicialização. O service worker também pode limpar os caches da origem. Não compartilhe o domínio com outro aplicativo nem instale a caixa em um subdiretório.

| Rota na origem pública | Quem responde | Requisito |
| --- | --- | --- |
| `/`, `/admin.js`, `/decoder.js`, CSS e ícones | Servidor de arquivos | Servir apenas o conteúdo de `frontend/standalone/push/`. |
| `/app.webmanifest` e `/sw.js` | Servidor de arquivos | Manifesto JSON e JavaScript com o tipo correto. Revalidar a cada atualização. |
| `GET /reader.json` | Configuração pública do ambiente | JSON sem autenticação, sem redirecionamento e sem segredos. |
| `POST /vault/*` | Backend compatível | Preservar o caminho e a origem. Responder em JSON, sem cache e sem redirecionamentos. |

A API precisa implementar o protocolo do leitor. Um servidor ntfy isolado não fornece esse contrato. O cliente usa `enroll`, `connect`, `status` e `confirm` na vinculação, `read`, `ack` e `delete` nas entregas e `config` e `subscribe` para avisos. Algumas chamadas dependem do tipo de entrega ou da etapa de aprovação. O cliente usa WebAuthn e espera desafios e mensagens cifrados pelo servidor. A requisição à API não envia cookies.

### Sessões de acesso

Atualize o serviço de cada Provider antes de publicar o PWA. O serviço deve aceitar `unlock`, `session` e `logout` em `/vault/`, além do protocolo de vinculação. O proxy deve preservar o cabeçalho `X-Private-Session` somente nas chamadas ao leitor correto. Exclua esse cabeçalho e os corpos das requisições e respostas dos logs. Use HTTPS e `Cache-Control: no-store`.

Sem vínculos, o PWA usa `app-start`, `app-finish` e `app-logout` no leitor padrão. A autorização temporária serve apenas para solicitar o primeiro vínculo com um convite válido em `POST /vault/enroll`. Mesmo em uma instalação com um único Provider, o adaptador precisa atender essa rota. O IndexedDB preserva a referência à passkey, a chave pública de verificação, o contador e uma chave local para decifrar os desafios. A chave privada da passkey permanece no autenticador.

Com vínculo existente, o PWA solicita um desafio de uso único em `unlock` e envia a resposta WebAuthn a `session`. O cadastro inicial já retorna uma sessão após verificar a criação da credencial. A aprovação no terminal continua obrigatória. O token fica apenas na memória do documento e expira em até 900 segundos. Cada leitura e alteração de avisos usa uma operação de uso único vinculada à sessão. O app encerra o acesso em caso de HTTP 401. Em caso de atualização com versões incompatíveis, feche e reabra o PWA sem limpar o IndexedDB.

Para vários Providers, configure o [Worker do Subscriber](cloudflare.md#outros-providers). Ele deve tratar `POST /vault/connect` internamente. Preserve `Origin`, `X-Private-Source`, `X-Private-Device`, `X-Private-Session` e `X-Private-Topic-Server` até o adaptador. Nunca repasse o token de origem ao servidor de destino. O exemplo de servidor único abaixo dispensa essa troca.

## Configurar o ambiente

Crie `/etc/private-subscriber/reader.json` fora do diretório do PWA, com permissão de leitura para o usuário do Caddy. Este exemplo usa HTTPS na porta padrão.

```json
{
  "origin": "https://caixa.example.org",
  "rpId": "caixa.example.org",
  "storage": "private-subscriber-prod"
}
```

- **`origin`** deve ser igual a `location.origin`, incluindo a porta se ela não for a padrão. Omita caminho e barra final.
- **`rpId`** deve ser igual a `location.hostname`, sem protocolo ou porta. Configure o mesmo valor no backend WebAuthn.
- **`storage`** nomeia o banco IndexedDB local. Em uma instalação existente, mantenha o valor já configurado, inclusive se o repositório mudar de nome. Mudá-lo pode fazer os aparelhos perderem o acesso à chave local.

Use outra origem para homologação. Trate mudanças de domínio como migrações de credenciais e planeje a revinculação dos aparelhos.

### Autorizar vários Providers

O adaptador da mesma origem anuncia o endereço padrão em `X-Private-Topic-Server` e a lista de origens HTTPS autorizadas em `X-Private-Topic-Servers` na resposta de `GET /reader.json`. Separe os endereços por vírgula, sem caminhos ou barras finais. O QR pode conter a própria origem ou o link do app com `?provider=https://avisos.example.org/`.

O PWA continua enviando as operações para `/vault/*` na origem do app. O cabeçalho `X-Private-Topic-Server` da requisição identifica o servidor de destino. Quando o cabeçalho está ausente, mantenha o servidor padrão dos vínculos antigos. Recuse endereços desconhecidos e nunca repasse a requisição a outro servidor em caso de erro.

No Cloudflare, siga o [guia de configuração dos Providers](cloudflare.md#outros-providers). O exemplo de Caddy abaixo usa apenas um backend. Para aceitar outros servidores, o backend deve implementar o mesmo catálogo e o roteamento por endereço autorizado.

## Preparar uma versão

Execute na raiz do checkout, com Bash, Git, GNU tar e GNU coreutils. A conta de implantação precisa escrever em `/srv/private-subscriber`. O servidor web precisa apenas ler os arquivos. O pacote vem do commit escolhido e não inclui alterações locais.

```bash
set -euo pipefail
base=/srv/private-subscriber
rev=$(git rev-parse --verify HEAD)
dest="$base/releases/$rev"
umask 022
mkdir -p "$base/releases"
mkdir "$dest"
git archive "$rev:frontend/standalone/push" | tar -x -C "$dest"
for f in index.html app.webmanifest admin.js decoder.js sw.js style.css icon.svg icon-{180,192,512}.png; do
  test -s "$dest/$f"
done
readlink "$base/current" || true
ln -sT "$dest" "$base/next-$rev"
mv -Tf "$base/next-$rev" "$base/current"
```

Anote o destino anterior de `current` para reversão. Na primeira instalação não há destino anterior. O comando `mkdir "$dest"` evita sobrescrever uma versão já preparada. Para reativar uma versão existente, use a seção de reversão.

## Servir com Caddy

O bloco abaixo encaminha `/vault/*` para a API e serve `/reader.json` e os arquivos do PWA a partir de diretórios separados. Adicione o bloco ao Caddyfile ativo ou salve-o em um arquivo separado e use `import`. Preserve os demais sites.

```caddyfile
{$CAIXA_HOST:caixa.example.org} {
	root * {$CAIXA_ROOT:/srv/private-subscriber/current}
	header {
		X-Content-Type-Options nosniff
		Referrer-Policy no-referrer
		Content-Security-Policy "frame-ancestors 'none'"
	}

	handle /vault/* {
		header Cache-Control "no-store"
		reverse_proxy {$CAIXA_API:127.0.0.1:9000} {
			header_down -Cache-Control
		}
	}

	handle /reader.json {
		root * {$CAIXA_CONFIG:/etc/private-subscriber}
		header Cache-Control "no-store"
		file_server
	}

	handle {
		header Cache-Control "no-cache"
		@manifest path /app.webmanifest
		header @manifest Content-Type application/manifest+json
		file_server
	}
}
```

Ajuste os valores padrão no exemplo ou defina as variáveis no ambiente do serviço Caddy.

| Variável | Padrão do exemplo | Uso |
| --- | --- | --- |
| `CAIXA_HOST` | `caixa.example.org` | Domínio público atendido pelo Caddy |
| `CAIXA_ROOT` | `/srv/private-subscriber/current` | Link para a versão ativa |
| `CAIXA_CONFIG` | `/etc/private-subscriber` | Diretório que contém `reader.json` |
| `CAIXA_API` | `127.0.0.1:9000` | Backend HTTP local, sem suprimir o prefixo `/vault/` |

Nas respostas de `/vault/`, o Caddy remove o cabeçalho `Cache-Control` recebido da API e envia apenas `Cache-Control: no-store`. O exemplo mantém o backend em loopback. Se o backend estiver em outra máquina, configure transporte HTTPS com validação de certificado. Limite o acesso ao serviço de origem. Não registre corpos de requisições, códigos de vinculação, assinaturas WebAuthn ou conteúdo de mensagens.

Com DNS apontando para o host e portas 80 e 443 acessíveis, o Caddy pode gerenciar o certificado HTTPS. Em uma instalação Linux com systemd, após integrar o bloco, valide o arquivo ativo e recarregue o serviço. Se usar variáveis de ambiente, a validação precisa receber os mesmos valores do serviço.

```bash
caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
sudo systemctl reload caddy
```

## Verificar o deploy

Defina a origem real. Os comandos abaixo consultam somente recursos públicos e verificam as duas configurações JSON, os arquivos essenciais e o tipo do service worker. Requerem Bash, curl e Python 3.

```bash
set -euo pipefail
url=https://caixa.example.org
curl -fsS "$url/reader.json" | python3 -c '
import json, sys
from urllib.parse import urlsplit
cfg = json.load(sys.stdin)
origin = sys.argv[1]
if cfg.get("origin") != origin or cfg.get("rpId") != urlsplit(origin).hostname or not cfg.get("storage"):
    sys.exit("Confira origin, rpId e storage")
' "$url"
curl -fsS "$url/app.webmanifest" | python3 -c '
import json, sys
if json.load(sys.stdin).get("display") != "standalone":
    sys.exit("Manifesto inesperado")
'
for f in index.html admin.js decoder.js sw.js style.css icon.svg icon-{180,192,512}.png; do
  test "$(curl -fsS -o /dev/null -w '%{http_code}' "$url/$f")" = 200
done
curl -fsSI "$url/sw.js" | grep -Ei '^content-type:.*javascript'
```

Depois, use um aparelho e um tópico de homologação.

1. Confira que a aba orienta a instalar o PWA. Abra pelo ícone, recuse a câmera e confirme o bloqueio. Libere a permissão. Em um perfil de teste sem vínculo, bloqueie temporariamente a requisição a `/reader.json` nas ferramentas do navegador e recarregue a página. Confira se aparece um aviso de erro e se o formulário e o botão da câmera ficam ocultos. Desbloqueie a requisição e recarregue. Cancele a criação da passkey e confirme que a câmera e o menu continuam bloqueados. Toque em **Criar chave de acesso**, conclua a verificação e confira se o navegador registra `/sw.js` e exibe **Vincular aparelho** com o botão **Ler QR Code**.
2. Siga o [fluxo de vinculação](uso.md#vincular-o-aparelho). Compare os oito grupos do identificador antes da aprovação.
3. Reabra pelo ícone e desbloqueie a caixa. Envie duas mensagens de teste e confira leitura, cópia e exclusão sem repetir a autenticação. Toque em **Bloquear** e confirme que é preciso usar a passkey novamente.
4. Se habilitou Web Push, confira em um aparelho real se o aviso chega sem o corpo da mensagem. Abra o aviso com o app fechado e confirme que a caixa exige a chave de acesso.

## Reverter uma versão

Escolha o identificador completo do commit anterior entre os diretórios de `releases`. Confirme que o backend e o `reader.json` continuam compatíveis. O exemplo troca apenas os arquivos do PWA.

```bash
set -euo pipefail
base=/srv/private-subscriber
ls -1 "$base/releases"
read -r -p "Commit anterior " anterior
[[ "$anterior" =~ ^[a-f0-9]{40}$ ]]
for f in index.html app.webmanifest admin.js decoder.js sw.js style.css icon.svg icon-{180,192,512}.png; do
  test -s "$base/releases/$anterior/$f"
done
ln -sT "$base/releases/$anterior" "$base/rollback-$$"
mv -Tf "$base/rollback-$$" "$base/current"
```

Feche e reabra o aplicativo para verificar a atualização do service worker. Repita as verificações do deploy. Preserve os dados locais dos aparelhos durante a reversão.

## Diagnóstico

| Sintoma | Verificação |
| --- | --- |
| O HTML abre, mas o vínculo não aparece | Confirme HTTPS, WebAuthn, armazenamento e os três campos de `reader.json`. O leitor não inicia dentro de um iframe. |
| A API responde com HTML, 404 ou 502 | Confira o destino de `CAIXA_API` e a preservação de `/vault/`. Não redirecione erros de API para `index.html`. |
| As chamadas expiram | O cliente cancela requisições ao cofre após 16 segundos. Verifique latência, erros e disponibilidade do backend. |
| A versão anterior continua visível | Confira o destino de `current`, os cabeçalhos de cache e o service worker ativo. |
| Avisos ausentes, mas leitura normal | Confira permissões, instalação na tela inicial e a configuração de Web Push no serviço. |

[Voltar à apresentação](../README.md) · [Guia do usuário](uso.md)
