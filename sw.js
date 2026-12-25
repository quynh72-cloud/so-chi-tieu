/* Giữ sẵn các tệp của ứng dụng trong máy để không có mạng vẫn mở được.
 * Mỗi lần sửa ứng dụng thì tăng số phiên bản dưới đây để điện thoại tải bản mới. */
const CACHE = 'so-chi-tieu-1';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'fonts.css', 'manifest.webmanifest', 'icon-192.png', 'apple-touch-icon.png',
  'fonts/be-vietnam-pro-400-latin.woff2', 'fonts/be-vietnam-pro-400-vietnamese.woff2', 'fonts/be-vietnam-pro-500-latin.woff2', 'fonts/be-vietnam-pro-500-vietnamese.woff2',
  'fonts/be-vietnam-pro-600-latin.woff2', 'fonts/be-vietnam-pro-600-vietnamese.woff2', 'fonts/phudu-500_800-latin.woff2', 'fonts/phudu-500_800-vietnamese.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('so-chi-tieu-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, {ignoreSearch: true}).then(hit => hit || fetch(e.request)));
});
