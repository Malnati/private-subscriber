/* global crypto, btoa, atob, TextEncoder, TextDecoder */
const subtle = crypto.subtle;
export const base64 = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)));
export const bytes = (value) =>
  Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (c) =>
    c.charCodeAt(0),
  );
const url64 = (raw) =>
  base64(raw).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
export const deviceKeys = () =>
  subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 3072,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    false,
    ["encrypt", "decrypt"],
  );
const unseal = (key, value) =>
  subtle.decrypt({ name: "RSA-OAEP" }, key, bytes(value));
export async function openEnvelope(key, box) {
  const raw = await unseal(key, box.wrapped);
  const aes = await subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  new Uint8Array(raw).fill(0);
  return new TextDecoder("utf-8", { fatal: true }).decode(
    await subtle.decrypt(
      { name: "AES-GCM", iv: bytes(box.iv) },
      aes,
      bytes(box.ciphertext),
    ),
  );
}

export function display(text, panel, clock) {
  let version = 0,
    timer;
  function hide() {
    version++;
    clock.clearTimeout(timer);
    text.textContent = "";
    panel.hidden = true;
  }
  return {
    hide,
    version: () => version,
    show(value, expected) {
      if (version !== expected || !value) throw Error();
      text.textContent = value;
      panel.hidden = false;
      timer = clock.setTimeout(hide, 30000);
    },
  };
}

// Convert the binary fields explicitly for Safari versions without JSON helpers.
function proof(credential) {
  const response = {};
  for (const field of [
    "clientDataJSON",
    "attestationObject",
    "signature",
    "authenticatorData",
    "userHandle",
  ]) {
    const data = credential.response[field];
    if (data) response[field] = url64(data);
  }
  return {
    id: credential.id,
    rawId: url64(credential.rawId),
    type: credential.type,
    response,
  };
}

export async function authorize(
  api,
  credentials,
  action,
  key,
  params,
  beforeVerify,
) {
  const { id, options, sealed } = await api(action, params);
  options.challenge = await unseal(key, sealed);
  const pairing = action === "pair";
  if (pairing) {
    options.user.id = bytes(options.user.id);
  } else {
    for (const entry of options.allowCredentials) entry.id = bytes(entry.id);
  }
  const credential = await credentials[pairing ? "create" : "get"]({
    publicKey: options,
  });
  beforeVerify();
  const result = await api("verify", { id, response: proof(credential) });
  if (pairing) {
    const raw = new TextEncoder().encode(
      base64(credential.rawId) + "." + params.spki,
    );
    const hash = await subtle.digest("SHA-256", raw);
    const local = Array.from(new Uint8Array(hash, 0, 16), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    if (result.device !== local) throw Error();
  }
  return result;
}
