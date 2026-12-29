/* global self, caches */
// Ignore even malformed payloads. Never forward message data or navigation targets.
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      await caches.delete("notifications-push-settings-v1");
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("push", (event) =>
  event.waitUntil(
    self.registration.showNotification("Framey Admin", {
      body: "[LOG] Atividade administrativa. Abra o leitor protegido para conferir ou renovar seus avisos.",
      tag: "activity",
      icon: "/icon-192.png",
    }),
  ),
);
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window" });
      const reader = windows.find(
        (client) => client.url === self.registration.scope,
      );
      return reader ? reader.focus() : self.clients.openWindow("/");
    })(),
  );
});
