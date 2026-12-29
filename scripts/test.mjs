import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const coverage = process.argv.includes("--coverage");

function report() {
  const cli = fileURLToPath(
    new URL("vitest.mjs", import.meta.resolve("vitest/package.json")),
  );
  const result = spawnSync(
    process.execPath,
    [
      cli,
      "run",
      "--reporter=json",
      "--includeTaskLocation",
      "--silent",
      ...(coverage ? ["--coverage"] : []),
    ],
    { cwd: root, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 },
  );

  const summary = JSON.parse(result.stdout);
  const failed =
    result.status !== 0 || !summary.success || !summary.numTotalTests;
  const lines = [
    `${failed ? "[ERRO]" : "[LOG]"} ${summary.numPassedTests}/${summary.numTotalTests} testes passaram. ` +
      (failed
        ? "Corrija as falhas e execute npm run --silent coverage novamente."
        : "Confira o resultado antes de publicar o PWA."),
  ];
  for (const suite of summary.testResults) {
    const failures = suite.assertionResults.filter(
      (test) => test.status === "failed",
    );
    if (suite.status === "failed" && !failures.length) {
      lines.push(`[ERRO] Revise a sintaxe e as importações de ${suite.name}.`);
    }
    for (const test of failures) {
      const line = test.location ? `, linha ${test.location.line}` : "";
      lines.push(
        `[ERRO] Revise ${suite.name.split("/").pop()}${line} · ${test.fullName}.`,
      );
    }
  }
  if (coverage) {
    const file = new URL("coverage/coverage-summary.json", root);
    const { total } = JSON.parse(readFileSync(file, "utf8"));
    lines.push(
      `[LOG] Cobertura de linhas ${total.lines.pct}%, funções ${total.functions.pct}% e ramos ${total.branches.pct}%. Confira os trechos pendentes em coverage/index.html.`,
    );
  }
  console.log(lines.join("\n"));
  process.exitCode = failed ? 1 : 0;
}

try {
  report();
} catch {
  console.error(
    "[ERRO] Relatório indisponível. Confira a versão do Node, execute npm ci e revise a configuração do Vitest antes de repetir os testes.",
  );
  process.exitCode = 1;
}
