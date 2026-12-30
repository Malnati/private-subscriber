# Acessibilidade no Private Subscriber

## Nosso compromisso

Queremos que pessoas com deficiência possam vincular o aparelho, desbloquear a caixa e ler mensagens com texto ampliado ou um leitor de tela, mantendo o conteúdo privado quando a caixa for bloqueada. A documentação e os canais de contribuição também devem ser acessíveis.

Usamos as [WCAG 2.2, nível AA](https://www.w3.org/TR/WCAG22/) como meta para o conteúdo web. Ainda não há uma avaliação completa de conformidade.

## Encontrou uma barreira?

[Abra um relato de acessibilidade](https://github.com/Malnati/private-subscriber/issues/new?template=acessibilidade.yml) e conte qual tarefa tentou fazer, onde encontrou dificuldade e o que ajudaria. Se quiser, inclua a versão do aplicativo, o sistema, o navegador ou terminal e a tecnologia assistiva utilizada. Basta uma descrição em texto. Imagens são opcionais e você não precisa informar deficiência ou diagnóstico.

A issue é pública. Use dados fictícios. Se a barreira também expuser informações privadas, siga a [política de segurança](SECURITY.md).

A manutenção prioriza barreiras que impedem a tarefa e considera as alternativas disponíveis. Acompanhe o andamento na própria issue e, se puder, confirme se a correção resolveu o problema.

## Ambientes de uso e testes

O [guia de instalação](docs/uso.md#instalar) cobre o Safari no iPhone e iPad e o Chrome no Android. Abra o aplicativo pelo ícone da tela inicial. Uma aba comum mostra as instruções de instalação. O aparelho precisa de bloqueio de tela e suporte a passkeys. Os testes em Chromium e as simulações de câmera e autenticação não cobrem todas as combinações de aparelho e tecnologia assistiva.

Os testes automatizados verificam o funcionamento do projeto. A compatibilidade com leitores de tela precisa de verificação manual em cada ambiente.

## Limitações conhecidas e alternativas

- A permissão da câmera é obrigatória mesmo para quem digita o convite. Se a leitura do QR Code for difícil, digite os 32 caracteres em **Código do terminal**. Peça o convite quando já estiver nessa tela. Ele expira em 60 segundos e o operador pode gerar outro.
- Uma mensagem aberta fica visível por até 30 segundos e é ocultada ao trocar de aplicativo. Prepare o leitor de tela antes de abrir. Se precisar de mais tempo, combine com o remetente uma entrega que permita releitura. Uma mensagem de leitura única não pode ser recuperada depois do resgate.
- Se cancelar a passkey, toque em **Desbloquear**. Quando o sistema oferecer essa opção, use o PIN do aparelho como alternativa à biometria.

## Como verificar mudanças

Com VoiceOver ou TalkBack, confira a ordem de leitura ao escolher um servidor, cancelar a passkey e voltar a **Desbloquear**. Aumente o texto e teste a navegação por teclado quando disponível. Verifique o anúncio de erros e a mudança de foco quando a mensagem for ocultada.

Use títulos em ordem lógica, links descritivos e alternativas em texto para imagens e diagramas. Confira se a informação continua compreensível sem cor. Registre no pull request o ambiente, as etapas verificadas e as limitações do teste. Ao mudar os requisitos ou resolver uma barreira, atualize esta declaração com a manutenção do projeto.
