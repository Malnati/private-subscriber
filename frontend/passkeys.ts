// Binary conversion also works in Safari versions without WebAuthn JSON helpers.
const binary = (value: string) =>
  Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
const encode = (value: ArrayBuffer) =>
  btoa(String.fromCharCode(...new Uint8Array(value)))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");

export async function ceremony(path: string, body: unknown, token?: string) {
  const response = await fetch("/notifications/api/v1/auth/" + path, {
    method: "POST",
    cache: "no-store",
    redirect: "error",
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: "Bearer " + token }),
    },
    body: JSON.stringify(body),
    keepalive: path === "logout",
  });
  if (!response.ok) throw response;
  return response.json();
}

export async function authenticate(code?: string) {
  if (window.top !== window) throw Error();
  const { id, options } = await ceremony("begin", code ? { code } : {});
  if ((code ? options.rp?.id : options.rpId) !== location.hostname)
    throw Error();
  options.challenge = binary(options.challenge);
  if (code) options.user.id = binary(options.user.id);
  const credential = (await navigator.credentials[code ? "create" : "get"]({
    publicKey: options,
  })) as PublicKeyCredential | null;
  if (!credential) throw Error();
  const response: Record<string, string> = {};
  for (const field of [
    "clientDataJSON",
    "attestationObject",
    "signature",
    "authenticatorData",
    "userHandle",
  ]) {
    const data = Reflect.get(credential.response, field);
    if (data) response[field] = encode(data);
  }
  return ceremony("finish", {
    id,
    credential: {
      id: credential.id,
      rawId: encode(credential.rawId),
      type: credential.type,
      response,
    },
  });
}
