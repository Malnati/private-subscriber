# Instalar o Private Subscriber

Este pacote contém o cliente estático. Para publicar o Worker, use o código da mesma tag e o [guia da Cloudflare](https://github.com/Malnati/private-subscriber/blob/main/docs/cloudflare.md).

1. Confirme o SHA-256 do arquivo baixado com o valor em `SHA256SUMS` da release.
2. Extraia o pacote em um diretório novo. Sirva somente o conteúdo de `public/` na raiz de uma origem HTTPS exclusiva.
3. Copie `examples/reader.example.json` para `/etc/private-subscriber/reader.json`. Defina a origem pública e o domínio WebAuthn. Preserve o campo `storage` nas atualizações.
4. Adapte `examples/Caddyfile` ao seu domínio, ao caminho absoluto de `public/` e ao endereço de uma API de leitura compatível. A API pública de publicação do Private Topic não expõe `/vault/*`. Na Cloudflare, use o Worker com o binding privado `Reader`.
5. Confira `/reader.json`, `/app.webmanifest` e `/sw.js`. Teste instalação, passkey, convite e leitura em homologação antes da troca da versão ativa.

Para reverter, reative o diretório anterior, mantenha o backend compatível e reabra o aplicativo sem apagar o IndexedDB. Veja o [guia de operação](https://github.com/Malnati/private-subscriber/blob/main/docs/devops.md).
