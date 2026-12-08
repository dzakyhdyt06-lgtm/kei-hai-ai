// Service worker Kei Hai AI: aplikasi tetap terbuka saat sinyal lemah.
// - Aset statis (_next/static, ikon, logo): cache dulu.
// - Halaman: ambil dari jaringan; bila offline, tampilkan versi terakhir atau halaman offline.
// Data project dan upload tetap butuh koneksi.
const VERSION = "khai-v3";
const STATIC_CACHE = `${VERSION}-static`;
const PAGE_CACHE = `${VERSION}-pages`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", event => {
  event.waitUntil(caches.open(STATIC_CACHE).then(c => c.addAll([OFFLINE_URL, "/icon-192.png", "/keihai-logo.png"])));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => !k.startsWith(VERSION)).map(k => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase & API luar tidak di-cache
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/")) return;

  if (url.pathname.startsWith("/_next/static/") || /\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(STATIC_CACHE).then(c => c.put(req, copy)); }
      return res;
    })));
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(fetch(req).then(res => {
      if (res.ok && res.type === "basic" && !res.redirected) { const copy = res.clone(); caches.open(PAGE_CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(async () => (await caches.match(req)) || (await caches.match(OFFLINE_URL))));
  }
});
