[Private Subscriber](../README.md) / Testes unitários

# Testar o leitor e o service worker

Use npm e Node.js 22.22.2 ou posterior da série 22, 24.15 ou posterior da série 24, ou 26 ou superior. Na raiz do repositório, execute `npm ci` para instalar as dependências de desenvolvimento. Os arquivos publicados continuam em `frontend/standalone/push/`.

| Objetivo | Comando |
| --- | --- |
| Rodar a suíte | `npm test --silent` |
| Rodar a suíte e medir a cobertura | `npm run --silent coverage` |

Os comandos exibem um resumo final. Em caso de falha, confira o arquivo, a linha e o nome do cenário indicado. Corrija o problema e repita a execução. O processo retorna código diferente de zero se houver falhas ou se o relatório estiver indisponível.

Abra `coverage/index.html` para inspecionar cada linha e cada condição. Para automação, leia `coverage/coverage-summary.json`. A medição inclui o código da aplicação em `admin.js`, `sw.js` e `src/subscriber.js`. O arquivo `decoder.js` contém a biblioteca externa jsQR e fica fora da medição.

## Testar o Worker

Os comandos `npm run check:worker`, `npm run deploy` e `npm run package` [validam os arquivos do PWA](../scripts/validate-pwa.mjs) antes de continuar. Para personalizar os ícones, preserve os nomes e as dimensões dos PNGs de 180, 192 e 512 pixels. O manifesto deve declarar os ícones de 192 e 512 pixels, usar `display` igual a `standalone` e manter `id`, `scope` e `start_url` na raiz. O teste no Chromium abre e decodifica os três ícones servidos pelo Worker.

Use `npm run check:worker` para validar o pacote do Wrangler sem publicar. Para executar os testes de navegador, instale o Chromium com `npx playwright install --with-deps chromium` e rode `npm run test:e2e`. Para usar o Chromium do sistema, informe o caminho em `CHROMIUM_PATH`.

A suíte inicia o Wrangler local nas portas 8790 e 8791. Ela verifica a página de configuração sem backend, o PWA conectado a um [Reader simulado](../e2e/reader.js), os arquivos servidos e a troca de sessão por RPC. Os testes unitários de [roteamento](../tests/subscriber.test.js) cobrem recusas e isolamento de Providers. Para validar passkeys e avisos em um aparelho real, siga a [verificação do deploy](devops.md#verificar-o-deploy).

## Como adicionar um cenário

1. Reproduza o comportamento esperado em um teste que falhe antes da correção. Para cada fluxo de sucesso, cubra pelo menos dois casos de exceção.
2. Use os mocks de [navegador](../tests/browser.js) ou de [service worker](../tests/worker.test.js). Controle respostas pendentes com promessas e avance o relógio simulado para verificar prazos.
3. Confira tanto o resultado visível quanto os efeitos colaterais, inclusive as operações que devem ser impedidas. Corrija o leitor e repita a suíte com cobertura.

O Vitest carrega o HTML real em JSDOM. A suíte simula rede, IndexedDB, WebAuthn, Web Crypto, câmera, decodificação de QR Code, área de transferência, notificações, caches e janelas. Os testes usam dados fictícios e dispensam um servidor, dispositivo ou credenciais.

## Cenários exercitados

| Fluxo | Exemplos de exceções |
| --- | --- |
| Abertura pelo ícone | Aba comum, evento de instalação sem relançamento e mudança no modo de exibição |
| Câmera obrigatória | Permissão negada, API ausente, câmera sem vídeo, revogação e interrupção durante o pedido |
| Instalação | Nome no manifesto, título da página, alternativas do iOS e notificações |
| Abertura sem Provider | Cadastro e uso da passkey sem convite, cancelamento, gesto obrigatório, falha no armazenamento e resposta tardia |
| Desbloqueio | Passkey cancelada, origem incorreta, desafio ou resposta tardios e vínculo revogado |
| Passkey única | Abertura de três caixas, cadastro sem nova biometria, chave divergente, falha na reconexão e respostas após bloqueio ou expiração |
| Sessão por servidor | Expiração, rotação, recusa HTTP 401, revogação em outra caixa e saída durante a leitura |
| Inicialização e retomada | Origem divergente, iframe, transação indisponível e dispositivo inesperado |
| Instalação | Diálogo cancelado ou indisponível |
| Convite por câmera ou digitação | Permissão negada, tempo esgotado, código inválido e captura tardia |
| Cadastro de Providers | QR desconhecido ou repetido, URL inválida, persistência abortada e remoção cancelada |
| Vínculo por servidor | Convite trocado, confirmação tardia ou recusada, chave do outro servidor preservada |
| Caixas simultâneas | Tópicos e IDs repetidos, indisponibilidade parcial, revogação isolada e resposta após remoção |
| Leitura por servidor | Falhas no resgate, verificação ou exclusão, troca de tela durante a autenticação e isolamento dos avisos |
| Topics | Vínculo pendente ou revogado, lista vazia e consulta indisponível |
| Câmera e troca de tela | Captura cancelada, convite em aparelho vinculado e confirmação tardia da chave ou da leitura |
| Seleção do servidor | Endereço divergente, servidor não autorizado e gravação abortada |
| Vinculação com passkey | Domínio incorreto, cancelamento, identificador divergente e erro de persistência |
| Confirmação e atualização da caixa | Prova recusada, vínculo ausente e resposta obsoleta |
| Agrupamento e validade | Tópico desconhecido, prazo ausente ou intervalo inválido |
| Leitura e recibo de teste | Entrega vencida, resposta tardia, envelope inválido e falha de confirmação |
| Cópia e ocultação | Acesso recusado, perda de foco e mudança de aba |
| Exclusão | Token ausente, confirmação malformada e indisponibilidade da API |
| Remoção do aparelho | Cancelamento, falha da assinatura e transação abortada |
| Inscrição, renovação e cancelamento de avisos | Permissão negada, troca de chave recusada e falha de verificação |
| Instalação e ativação do worker | Rejeição de instalação e falhas ao enumerar ou remover caches |
| Recebimento e abertura de avisos | Payload inválido, falha de notificação, foco ou abertura de janela |

A lista pode exibir apenas o modo de leitura quando faltam datas. Para abrir o conteúdo, a resposta de verificação precisa trazer `expires` em segundos inteiros no futuro. A aprovação exige `approved` booleano. Quando há token de exclusão, o cofre precisa responder com `ok` igual ao booleano `true` para o leitor confirmar a remoção.

A suíte cobre o contrato do cliente. Para validar permissões do sistema, entrega real de push e compatibilidade com o servidor, siga o [roteiro de homologação](devops.md#verificar-o-deploy).
