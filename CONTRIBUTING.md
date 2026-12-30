# Como contribuir com o Private Subscriber

Comece pelo [código de conduta](CODE_OF_CONDUCT.md). Para discutir uma ideia antes de implementar, use [Ideias](https://github.com/Malnati/private-subscriber/discussions/categories/ideas). Para uma correção ou proposta definida, pesquise nas [issues](https://github.com/Malnati/private-subscriber/issues) e descreva a mudança desejada ou o erro com um exemplo mínimo. Se houver risco de exposição de dados ou acesso indevido, siga a [política de segurança](SECURITY.md).

## Preparar e testar

Crie uma branch a partir de `main` no seu fork ou no repositório, se tiver permissão. Execute os comandos na raiz do projeto.

Use npm e Node.js 24.15 ou posterior da série 24. Veja as outras versões compatíveis no [guia de testes](docs/testes.md). A suíte usa dados fictícios e simula o navegador, WebAuthn, câmera e notificações.

```sh
npm ci
npm run --silent coverage
npm run check:worker
```

Para cada fluxo, cubra sucesso e pelo menos duas exceções. Quando alterar o PWA ou a integração com o Worker, rode `npm run test:e2e` com o Chromium do Playwright ou defina `CHROMIUM_PATH` para usar o navegador local. Confira o bloqueio e o isolamento entre provedores. Consulte também o [guia de testes](docs/testes.md).

## Enviar a mudança

1. Mantenha o pull request focado em um problema. Para corrigir um erro, adicione um teste que o reproduza e mostre que passa com a correção.
2. Atualize os exemplos afetados. Para mudanças visíveis, siga as [verificações de acessibilidade](ACCESSIBILITY.md) e descreva o resultado em texto.
3. Revise o diff e remova dados reais, inclusive de capturas e logs. Não é preciso publicar uma versão nem usar credenciais de produção.
4. Abra o pull request para `main`, explique o impacto e informe os comandos executados, os resultados e o que ficou sem teste. Para alterações só de documentação, verifique os links e a precisão das instruções.
