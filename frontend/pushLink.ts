export function readerOrigin(value: unknown): string | undefined {
  if (value === undefined) return;
  if (
    typeof value !== "string" ||
    !value.startsWith("https://") ||
    new URL(value).origin !== value ||
    new URL(value).port === "0"
  )
    throw Error(
      "[ERRO] Origem do leitor inválida. Configure READER_ORIGIN com uma origem HTTPS sem caminho.",
    );
  return value;
}

export function pushLink(
  server: string,
  topic: string,
  reader?: string,
): string {
  const address = new URL(server);
  if (
    address.protocol !== "https:" ||
    address.username ||
    address.password ||
    address.pathname !== "/" ||
    address.search ||
    address.hash ||
    !/^[a-zA-Z0-9_-]{1,64}$/.test(topic)
  )
    throw Error("Destino inválido. Confira o servidor e o tópico.");
  if (readerOrigin(reader)) {
    if (reader === address.origin)
      throw Error(
        "[ERRO] Domínio repetido. Use um leitor separado ou desative READER_ORIGIN.",
      );
    return (
      reader + "/?" + new URLSearchParams({ server: address.origin, topic })
    );
  }
  return new URL("/notifications/push/?topic=" + topic, address.origin).href;
}
