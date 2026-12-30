import { execFileSync } from "node:child_process";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

const source = new URL("../frontend/standalone/push/", import.meta.url);
let root, manifest;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "subscriber-pwa-"));
  cpSync(source, root, { recursive: true });
  manifest = JSON.parse(readFileSync(join(root, "app.webmanifest"), "utf8"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

function validate() {
  writeFileSync(join(root, "app.webmanifest"), JSON.stringify(manifest));
  execFileSync(process.execPath, ["scripts/validate-pwa.mjs", root], {
    stdio: "pipe",
  });
}

it("aceita a instalação publicada com nome personalizado", () => {
  manifest.name = "Caixa de teste";
  expect(validate).not.toThrow();
});

it.each([
  ["display", "browser"],
  ["scope", "/outro/"],
  ["start_url", "https://example.org/"],
  ["icons", []],
])("impede a distribuição com %s inválido", (key, value) => {
  manifest[key] = value;
  expect(validate).toThrow(key);
});

it("recusa ícone com dimensões diferentes das anunciadas", () => {
  cpSync(join(root, "icon-192.png"), join(root, "icon-512.png"));
  expect(validate).toThrow("icon-512.png");
});

it("recusa um ícone que não faz parte do pacote", () => {
  manifest.icons[0].src = "ausente.png";
  expect(validate).toThrow("icons");
});
