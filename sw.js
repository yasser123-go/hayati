// Offline support: keeps the app shell on the phone; food database and AI always go to the network.
const CACHE = "hayati-v3-1";

// Reminders: the server sends an empty push; we pick the text here.
const WATER_LINES = [
  "Time for a glass of water 💧",
  "Drink some water now 💧 Your body and your training will thank you.",
  "Hydration check 💧 Have a glass of water.",
  "Small sip, big difference 💧 Drink a glass of water.",
  "Chreb chi kas dyal lma 💧"
];
self.addEventListener("push", e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch (err) { data = {}; }
  const body = data.body || WATER_LINES[Math.floor(Math.random() * WATER_LINES.length)];
  e.waitUntil(self.registration.showNotification(data.title || "Hayati", {
    body, icon: "./icon-192.png", badge: "./icon-192.png", tag: data.tag || "water", renotify: true, data: { url: "./index.html#today" }
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./index.html#today", self.location.href).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) { if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
const SHELL = ["./", "./index.html", "./workout.js", "./exercises.json", "./manifest.webmanifest", "./icon-192.png", "./icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  if (u.origin === location.origin) {
    // network first so updates show up, cache as fallback when offline
    e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match("./index.html"))));
  } else if (/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(u.host)) {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const c = res.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); return res; })));
  }
});
