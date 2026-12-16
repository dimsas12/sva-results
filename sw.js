/* Service worker: network-first with an offline fallback. public.json is never served from
 * cache while online (fetched with no-store); the cache only keeps the last good copy. */
'use strict';
var CACHE = 'sva-results-v2';
var SHELL = ['./', 'style.css', 'app.js', 'logic.js', 'charts.js', 'i18n.js', 'config.js', 'logo.svg',
  'fonts/Inter-Regular.woff2', 'fonts/Inter-SemiBold.woff2', 'public.json'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL.map(function (u) { return new Request(u, { cache: 'reload' }); })); })
    .then(function () { return self.skipWaiting(); }).catch(function () { /* offline install is optional */ }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  var isData = /public\.json$/.test(url.pathname);
  var fetchReq = isData ? new Request(req.url, { cache: 'no-store' }) : req;
  e.respondWith(fetch(fetchReq).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || Response.error(); });
  }));
});
