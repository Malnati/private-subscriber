[Private Subscriber](../README.md) / Documentação

# Documentação da Caixa Privada

Para receber mensagens no celular, siga o [guia do usuário](uso.md). Para publicar o PWA e conectá-lo à API, consulte o [guia de implantação e operação](devops.md).

## Usar o aplicativo

1. [Instalar no iPhone, iPad ou Android](uso.md#instalar)
2. [Verificar a câmera e desbloquear com passkey](uso.md#desbloquear-o-aplicativo)
3. [Usar Providers, a câmera e Topics](uso.md#navegar-pelo-menu-inferior)
4. [Adicionar outro servidor por QR Code](uso.md#adicionar-outro-servidor)
5. [Vincular o aparelho com o código do terminal](uso.md#vincular-o-aparelho)
6. [Ler, copiar e excluir mensagens](uso.md#ler-copiar-e-excluir)
7. [Ativar ou desativar avisos](uso.md#avisos)

Se perdeu o celular ou vai trocá-lo, veja [como solicitar a revogação do aparelho](uso.md#trocar-ou-perder-o-aparelho). Para dificuldades com a câmera, o código ou a leitura, consulte [problemas frequentes](uso.md#problemas-frequentes).

## Distribuição

- [GitHub Template, Deploy to Cloudflare e Workers Template](cloudflare.md)
- [Instalar, verificar ou publicar uma release](releases.md)

## Publicar o PWA

1. [Conferir os requisitos de HTTPS e as rotas da API](devops.md#antes-de-publicar)
2. [Configurar o arquivo público `reader.json`](devops.md#configurar-o-ambiente)
3. [Preparar uma versão a partir de um commit](devops.md#preparar-uma-versão)
4. [Configurar o Caddy com o exemplo completo](devops.md#servir-com-caddy)
5. [Verificar a publicação e testar a vinculação](devops.md#verificar-o-deploy)

## Manter a instalação

- [Executar os testes unitários e conferir a cobertura](testes.md)
- [Diagnosticar falhas de acesso, atualização e avisos](devops.md#diagnóstico)
- [Reverter para uma versão anterior do PWA](devops.md#reverter-uma-versão)
