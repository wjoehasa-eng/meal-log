const CACHE = 'meal-log-v3';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = req.url;
  // 시트(Apps Script)·Gemini API 는 캐시하지 않고 항상 네트워크로 보냅니다.
  if (url.indexOf('script.google.com') >= 0 || url.indexOf('generativelanguage.googleapis.com') >= 0) return;

  // 페이지 이동은 HTTP 캐시(최대 10분)를 건너뛰고 새 HTML 을 받아 옵니다 — 배포 직후에도 최신 화면.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' }).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('./index.html', copy));
        }
        return res;
      }).catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  e.respondWith(
    fetch(req).then((res) => {
      if (res && res.status === 200 && res.type === 'basic' && url.indexOf(location.origin) === 0) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }).catch(() => caches.match(req))
  );
});
