/* global self, caches, URL, fetch */
// Cache only a generic fallback. Never persist credentials, events or responses from ntfy.
const cacheName = "notifications-push-settings-v1";
const scope = self.registration.scope;
self.addEventListener("install", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      await cache.add("./offline.html");
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  if (
    event.request.mode === "navigate" &&
    event.request.url.startsWith(scope)
  ) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match("./offline.html")),
    );
  }
});
self.addEventListener("push", (event) =>
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheName);
      const response = await cache.match(new URL("./preferences", scope));
      const prefs = response ? await response.json() : null;
      let data;
      try {
        data = event.data?.json();
      } catch {
        data = null;
      }
      const msg = data?.message;
      const profile = self.readerConfig;
      // Old cached subscriptions cannot opt back into previews after a policy change.
      const allowed = profile
        ? profile.servers.includes(prefs?.server) &&
          typeof msg?.topic === "string" &&
          ![...profile.blocked, ...profile.liveOnly].some(
            (prefix) =>
              msg.topic.toLowerCase() === prefix ||
              msg.topic.toLowerCase().startsWith(prefix + "-"),
          )
        : !prefs?.server;
      const matches =
        prefs &&
        data?.event === "message" &&
        msg?.event === "message" &&
        allowed &&
        (prefs.topics || [prefs.topic]).includes(msg.topic) &&
        data.subscription_id ===
          (prefs.server || self.location.origin) + "/" + msg.topic;
      const title =
        matches && prefs.topic === msg.topic && prefs.preview
          ? msg.title || msg.topic
          : (profile?.name ?? "Notifications");
      const body = matches
        ? prefs.topic === msg.topic && prefs.preview
          ? msg.message
          : "[LOG] Nova mensagem. Abra o leitor para acompanhar o tópico."
        : "[AVISO] Abra o leitor e renove a assinatura para continuar recebendo avisos.";
      await self.registration.showNotification(title, {
        body,
        icon: "./icon-192.png",
        tag: matches ? msg.id : "renew",
        data: {
          topic: matches ? msg.topic : undefined,
          ...(prefs?.server && { server: prefs.server }),
        },
      });
      if (matches) {
        for (const client of await self.clients.matchAll({ type: "window" })) {
          if (client.url.startsWith(scope))
            client.postMessage(
              prefs.server ? { ...msg, server: prefs.server } : msg,
            );
        }
      }
    })(),
  ),
);
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const target = new URL(scope);
      const topic = event.notification.data?.topic;
      const server = event.notification.data?.server;
      if (server) target.searchParams.set("server", server);
      if (topic) target.searchParams.set("topic", topic);
      for (const client of await self.clients.matchAll({ type: "window" })) {
        if (client.url === target.href) return client.focus();
      }
      return self.clients.openWindow(target.href);
    })(),
  );
});
