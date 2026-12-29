import { cp, mkdir, readdir, readFile } from "node:fs/promises";
import { build } from "esbuild";
import process from "node:process";
import { verifyScript } from "./verify-script.mjs";

const directory = "dist/reader";
let file;
try {
  await mkdir(directory, { recursive: true });
  await cp("src/frontend/public/push", directory, { recursive: true });
  await build({
    entryPoints: {
      admin: "worker/admin.mjs",
      invitations: "worker/invitations.mjs",
      decoder: "jsqr",
    },
    external: ["./decoder.js"],
    outdir: directory,
    bundle: true,
    minify: true,
    format: "esm",
    platform: "browser",
    define: { "process.env.NODE_ENV": '"production"' },
    logLevel: "silent",
  });
  const scripts = (await readdir(directory)).filter((name) =>
    name.endsWith(".js"),
  );
  for (const name of scripts) {
    file = name;
    verifyScript(await readFile(directory + "/" + name, "utf8"));
  }
  process.stdout.write(
    `[LOG] Leitor compilado e ${scripts.length} scripts validados. Confira a prévia antes de publicar.\n`,
  );
} catch (error) {
  process.exitCode = 1;
  const message =
    file && error.message?.startsWith("[ERRO]")
      ? error.message
      : "[ERRO] Falha no build do leitor. Revise as dependências e o diretório de saída antes de repetir.";
  process.stderr.write(message + (file ? " Arquivo " + file + "." : "") + "\n");
}
