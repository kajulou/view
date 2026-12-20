// Service Worker: fasst IndexedDB nie an. VERSION muss zu js/version.js passen (tests/sw.test.js).
const VERSION = "1.2.0";
const CACHE = `kueche-${VERSION}`;
const FILES = [
  "./",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512-maskable.png",
  "icons/icon-512.png",
  "index.html",
  "js/app.js",
  "js/backup.js",
  "js/calcpad.js",
  "js/db.js",
  "js/installhint.js",
  "js/logic.js",
  "js/photo.js",
  "js/screens/archiv.js",
  "js/screens/einkauf.js",
  "js/screens/einstellungen.js",
  "js/screens/geld.js",
  "js/screens/notizen.js",
  "js/screens/produkt.js",
  "js/screens/rechner.js",
  "js/screens/shared.js",
  "js/screens/start.js",
  "js/screens/verlauf.js",
  "js/screens/vorrat.js",
  "js/ui.js",
  "js/version.js",
  "manifest.webmanifest",
  "styles.css",
];

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))));

self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("kueche-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim())
));

self.addEventListener("message", (e) => { if (e.data?.type === "skipWaiting") self.skipWaiting(); });

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => hit || fetch(e.request)));
});
