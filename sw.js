const CACHE_NAME = 'dolar-borc-offline-v1';

// Uygulama kabuğu ve kullanılan tüm harici CDN kütüphaneleri
const PRECACHE_ASSETS = [
  './',
  './index.html',
  'https://cdn.tailwindcss.com',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js'
];

// Kurulum: Tüm temel dosyaları ve kütüphaneleri cihaz önbelleğine kaydet
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      for (const url of PRECACHE_ASSETS) {
        try {
          const req = new Request(url, { mode: url.startsWith('http') ? 'cors' : 'same-origin' });
          const res = await fetch(req);
          if (res && (res.ok || res.type === 'opaque')) {
            await cache.put(url, res);
          }
        } catch (err) {
          // Harici CDN CORS engeline takılırsa no-cors (opaque) olarak önbelleğe al
          try {
            const opaqueRes = await fetch(new Request(url, { mode: 'no-cors' }));
            if (opaqueRes) await cache.put(url, opaqueRes);
          } catch (_) {}
        }
      }
    })
  );
});

// Aktivasyon: Eski önbellek sürümlerini temizle
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// İstek Yönetimi: Veritabanı ve canlı kur API isteklerini ağa bırak, arayüz ve kütüphaneleri önbellekten sun
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Supabase veritabanı ve canlı kur API çağrılarını önbellekleme
  if (
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('er-api.com') ||
    url.hostname.includes('frankfurter.app')
  ) {
    return;
  }

  // Sayfa gezinmeleri (iPhone ana ekrandan çevrimdışı ilk açılış dahil)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return response;
        })
        .catch(() => caches.match('./index.html').then((cached) => cached || caches.match('./')))
    );
    return;
  }

  // Statik dosyalar ve CDN scriptleri için Cache-First + Arka Plan Güncelleme
  event.respondWith(
    caches.match(request).then((cached) => {
      const fetchPromise = fetch(request)
        .then((networkRes) => {
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            const copy = networkRes.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkRes;
        })
        .catch(() => cached);

      return cached || fetchPromise;
    })
  );
});