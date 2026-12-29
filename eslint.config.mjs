// eslint.config.mjs
import js from "@eslint/js";
import ts from "typescript-eslint";
export default [
  {
    ignores: [
      ".venv/**",
      ".agent-code-toolkit/**",
      "dist/**",
      "output/**",
      "test-results/**",
      ".report/**",
    ],
  },
  js.configs.recommended,
  ...ts.configs.recommended,
];
