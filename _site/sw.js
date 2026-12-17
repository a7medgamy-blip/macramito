/* مكرميتو — service worker: بيخزّن القشرة والصور، والـ API دايمًا من الشبكة */
var VERSION = 'mk-v2';
var SHELL = [
  '/', '/index.html', '/shop.html', '/product.html', '/cart.html', '/checkout.html', '/admin.html',
  '/assets/style.css', '/assets/store.js', '/assets/theme.js',
  '/favicon.svg', '/manifest.json', '/icons/icon-192.png', '/icons/icon-512.png'
];

self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(VERSION)
      .then(function (c) { return c.addAll(SHELL); })
      .catch(function () {})
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  // الأوردرات والمنتجات لازم تبقى حية
  if (url.origin === location.origin && url.pathname.indexOf('/api/') === 0) return;

  if (req.destination === 'image') {
    e.respondWith(
      caches.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          var copy = res.clone();
          caches.open(VERSION).then(function (c) { c.put(req, copy); });
          return res;
        }).catch(function () { return hit; });
      })
    );
    return;
  }

  e.respondWith(
    fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(VERSION).then(function (c) { c.put(req, copy); });
      return res;
    }).catch(function () {
      return caches.match(req).then(function (hit) { return hit || caches.match('/index.html'); });
    })
  );
});
