import { Linter } from "eslint";

const linter = new Linter();
const config = {
  languageOptions: {
    globals: {
      window: "readonly",
      self: "readonly",
      setTimeout: "readonly",
      setInterval: "readonly",
    },
  },
  linterOptions: { noInlineConfig: true },
  rules: {
    "no-eval": "error",
    "no-new-func": "error",
    "no-implied-eval": "error",
  },
};

// Inspect the distributed scripts, including the minified dependencies.
// Never include script fragments in build diagnostics.
export function verifyScript(source) {
  const finding = linter
    .verify(source, config)
    .find((issue) => issue.severity === 2);
  if (finding) {
    throw new Error(
      `[ERRO] JavaScript incompatível com a CSP (${finding.ruleId || "sintaxe"}, linha ${finding.line}). Revise o código e as dependências antes de publicar.`,
    );
  }
}
