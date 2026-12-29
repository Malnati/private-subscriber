// Only the final suite summary may be printed. Assertions can contain private links.
export default async function* report(events) {
  for await (const { type, data } of events) {
    if (type !== "test:summary" || data.file) continue;
    const { tests, passed, failed } = data.counts;
    const result =
      "Leitor com " +
      passed +
      "/" +
      tests +
      " testes aprovados e " +
      failed +
      " falha(s).";
    yield failed || data.success === false
      ? "[ERRO] " +
        result +
        " Revise os testes em worker/ e execute npm run test:reader novamente.\n"
      : "[LOG] " + result + " Valide a compilação com npm run build:reader.\n";
  }
}
