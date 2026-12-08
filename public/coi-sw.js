// Canlı demo için yalıtım işçisi.
// ESP32 simülasyonu SharedArrayBuffer ister; tarayıcı bunu yalnız COOP/COEP başlıklı sayfada açar.
// GitHub Pages bu başlıkları göndermez; bu işçi aynı kökenden gelen yanıtlara ekler.
// Geliştirme sunucusu başlıkları kendisi gönderir; orada işçi kaydedilmez (index.html).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (olay) => olay.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (olay) => {
  const istek = olay.request;
  if (istek.cache === 'only-if-cached' && istek.mode !== 'same-origin') return;
  if (new URL(istek.url).origin !== self.location.origin) return;
  olay.respondWith(
    fetch(istek).then((yanit) => {
      if (yanit.status === 0) return yanit;
      const basliklar = new Headers(yanit.headers);
      basliklar.set('Cross-Origin-Opener-Policy', 'same-origin');
      basliklar.set('Cross-Origin-Embedder-Policy', 'require-corp');
      return new Response(yanit.body, { status: yanit.status, statusText: yanit.statusText, headers: basliklar });
    }),
  );
});
