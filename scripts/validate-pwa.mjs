import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root =
  process.argv[2] ??
  fileURLToPath(new URL("../frontend/standalone/push/", import.meta.url));

function validate() {
  const manifest = JSON.parse(
    readFileSync(join(root, "app.webmanifest"), "utf8"),
  );
  if (manifest.display !== "standalone")
    throw Error("app.webmanifest exige display standalone");
  for (const key of ["id", "scope", "start_url"]) {
    if (!["./", "/"].includes(manifest[key]))
      throw Error(`app.webmanifest exige ${key} na raiz do domínio`);
  }

  // The 180 px Apple touch icon is linked directly from index.html.
  for (const size of [180, 192, 512]) {
    const name = `icon-${size}.png`;
    if (
      size !== 180 &&
      !manifest.icons?.some(
        (icon) =>
          [name, "./" + name, "/" + name].includes(icon.src) &&
          icon.type === "image/png" &&
          icon.sizes === `${size}x${size}`,
      )
    )
      throw Error(`app.webmanifest precisa declarar ${name} em icons`);

    const data = readFileSync(join(root, name));
    if (
      data.length < 33 ||
      data.toString("hex", 0, 16) !== "89504e470d0a1a0a0000000d49484452" ||
      data.readUInt32BE(16) !== size ||
      data.readUInt32BE(20) !== size
    )
      throw Error(`${name} precisa ser um PNG de ${size}x${size}`);
  }
}

try {
  validate();
} catch (error) {
  console.error("[ERRO] PWA inválido.", error.message);
  process.exitCode = 1;
}
