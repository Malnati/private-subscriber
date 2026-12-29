import test from "node:test";
import assert from "node:assert/strict";

for (const failed of [0, 1, 2]) {
  test(
    "resumo sem rastros ou segredos com " + failed + " falha(s)",
    async () => {
      const { default: report } = await import("./report.mjs");
      const data = { counts: { tests: 5, passed: 5 - failed, failed } };
      const events = [
        { type: "test:stderr", data: { message: "privateValue" } },
        {
          type: "test:fail",
          data: { details: { error: { stack: "privateValue" } } },
        },
        { type: "test:summary", data: { ...data, file: "privateValue" } },
        { type: "test:summary", data },
      ];
      const messages = [];
      for await (const message of report(events)) messages.push(message);
      assert.equal(messages.length, 1);
      assert.match(
        messages[0],
        failed ? /^\[ERRO\].*Revise/ : /^\[LOG\].*Valide/,
      );
      assert.doesNotMatch(messages[0], /privateValue/);
    },
  );
}
