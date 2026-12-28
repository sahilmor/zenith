// Shows notifications, and the offline page.
//
// Without a connection, opening Zenith shows offline.html instead of the browser's own error.
// Nothing else is kept on the device: a shared board must never show old cards.
// Raise the number when offline.html changes.
const CACHE = 'offline-1';

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('/offline.html')));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)))),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.mode === 'navigate')
    event.respondWith(fetch(event.request).catch(() => caches.match('/offline.html')));
});

// Sent by the server (push.service.ts) when someone is given a card, mentioned or answered. Always
// shown, also while Zenith is open: Safari stops push for a site that keeps one to itself.
self.addEventListener('push', (event) => {
  const { title, body, url } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, { body, icon: '/icon/192', data: { url } }),
  );
});

// In a new window, so nothing half typed in an open one is lost.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data.url));
});
