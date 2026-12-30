[Private Subscriber](../README.md) / [Documentação](README.md) / Releases

# Instalar uma release

Em [GitHub Releases](https://github.com/Malnati/private-subscriber/releases), selecione uma versão compatível com a API. Os arquivos `private-subscriber-*.tar.gz` e `.zip` contêm o mesmo PWA estático e o guia de instalação. Os arquivos **Source code** do GitHub contêm o projeto completo para [publicar o Worker](cloudflare.md).

Para verificar os artefatos de uma versão pública, ajuste a tag abaixo. Use uma versão do GitHub CLI com `gh attestation verify` e GNU coreutils em uma pasta vazia.

```bash
set -euo pipefail
repo=Malnati/private-subscriber
tag=v0.1.0-rc.1
gh release download "$tag" --repo "$repo" --pattern 'private-subscriber-*' --pattern SHA256SUMS
sha256sum --check SHA256SUMS
pkg="private-subscriber-${tag#v}.tar.gz"
if ! gh attestation verify "$pkg" --repo "$repo" --source-ref "refs/tags/$tag"; then
  # Se o download direto falhar, consulte a assinatura pela API do GitHub.
  digest=$(sha256sum "$pkg" | cut -d ' ' -f 1)
  gh api "repos/$repo/attestations/sha256:$digest" --jq '.attestations[].bundle | select(. != null)' > attestation.jsonl
  gh attestation verify "$pkg" --repo "$repo" --source-ref "refs/tags/$tag" --bundle attestation.jsonl
fi
tar -xzf "$pkg"
```

Leia [INSTALL.md](../INSTALL.md). Sirva somente `public/` e mantenha a configuração do ambiente fora desse diretório. Para reverter, reative o diretório anterior.

## Publicar uma versão

A [automação](../.github/workflows/distribution.yml) valida pull requests e pushes na `main`. Para reproduzir o empacotamento em Linux, use Node.js 24, Bash, GNU tar, coreutils, gzip, zip e unzip.

```bash
npm ci
npm run --silent coverage
npm run check:worker
npx playwright install --with-deps chromium
npm run test:e2e
npm run package -- v1.0.0-rc.1
(cd dist && sha256sum --check SHA256SUMS)
```

O script lê os arquivos da árvore de trabalho e compara os dois pacotes extraídos com a seleção original. A versão vem da tag. Para publicar, escolha um commit validado e uma tag nova. Use `vX.Y.Z-rc.N` para pré-releases e `vX.Y.Z` para versões estáveis.

```bash
git tag -a v1.0.0-rc.1 -m "Private Subscriber 1.0.0-rc.1"
git push origin v1.0.0-rc.1
```

O push da tag repete os testes e envia os dois pacotes e `SHA256SUMS` à release com notas geradas pelo GitHub. Nos repositórios públicos, inclui atestação de procedência. A publicação exige GitHub Actions habilitado e permissão de escrita em conteúdo e atestações. O workflow não publica na Cloudflare. Registre nas notas a versão compatível do Private Topic e qualquer migração de origem, passkeys ou armazenamento.
