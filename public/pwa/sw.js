const CACHE = "suporte-ti-v3";
const ASSETS = [
  "/",
  "/index.html",
  "/professor.html",
  "/secretaria.html",
  "/admin.html",
  "/css/style.css",
  "/js/api.js",
  "/js/login.js",
  "/js/professor.js",
  "/js/secretaria.js",
  "/js/admin.js",
  "/pwa/manifest.webmanifest",
  "/assets/alarm.mp3"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
});

self.addEventListener("fetch", (e) => {
  e.respondWith(caches.match(e.request).then(r => r || fetch(e.request)));
});