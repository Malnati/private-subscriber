const hosts = [
  "ntfy.framey.aneety.com",
  "dev.ntfy.framey.aneety.com",
  "test.ntfy.framey.aneety.com",
  "qa.ntfy.framey.aneety.com",
];
export const servers = hosts.map((host) => "https://" + host);
export function destination(server, topic) {
  if (
    !servers.includes(server) ||
    typeof topic !== "string" ||
    /^framey-(admin|logto)(-|$)/i.test(topic) ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(topic)
  )
    return null;
  return { server, topic };
}
