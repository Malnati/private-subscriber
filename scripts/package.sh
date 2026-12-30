#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export TZ=UTC LC_ALL=C
tag=${1:-}
number='(0|[1-9][0-9]*)'
if [[ ! "$tag" =~ ^v$number\.$number\.$number(-rc\.$number)?$ ]]; then
  echo "Use uma versão como v1.2.3 ou v1.2.3-rc.1." >&2
  exit 1
fi

name="private-subscriber-${tag#v}"
mkdir -p dist
out="$PWD/dist"
stage=$(mktemp -d "$out/.package.XXXXXXXX")
trap 'rm -rf -- "$stage"' EXIT
dir="$stage/$name"
mkdir -p "$dir/public" "$dir/examples"
files=(index.html admin.js sw.js decoder.js style.css app.webmanifest icon.svg icon-{180,192,512}.png)
for file in "${files[@]}"; do
  src="frontend/standalone/push/$file"
  test -s "$src" && test ! -L "$src" || { echo "Arquivo inválido: $src" >&2; exit 1; }
  install -m 644 "$src" "$dir/public/"
done
node scripts/validate-pwa.mjs "$dir/public"
install -m 644 LICENSE INSTALL.md "$dir/"
install -m 644 examples/{Caddyfile,reader.example.json} "$dir/examples/"
printf '%s\n' "$tag" > "$dir/VERSION"
chmod 644 "$dir/VERSION"
chmod 755 "$dir" "$dir/public" "$dir/examples"
cd "$stage"
# Normalize file order, timestamps and owners so repeated builds match.
find "$name" -exec touch -t 200001010000 {} +
tar --sort=name --owner=0 --group=0 --numeric-owner -cf - "$name" | gzip -n > "$name.tar.gz"
find "$name" -type f | sort | zip -q -X "$name.zip" -@
sha256sum "$name.tar.gz" "$name.zip" > SHA256SUMS
mkdir tar-check zip-check
tar -xzf "$name.tar.gz" -C tar-check
unzip -q "$name.zip" -d zip-check
diff -r "$name" "tar-check/$name"
diff -r "$name" "zip-check/$name"
mv "$name.tar.gz" "$name.zip" SHA256SUMS "$out/"
