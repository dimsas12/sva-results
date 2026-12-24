/* Service worker: network-first with an offline fallback. singles.json is never served from
 * cache while online (fetched with no-store). A new CACHE name wipes what older versions stored. */
'use strict';
var CACHE = 'sva-site-v19';
var SHELL = ['./', 'en/', 'nba/', 'european-basketball/', 'football/', 'en/nba/', 'en/european-basketball/', 'en/football/',
  'style.css', 'app.js', 'scene.js', 'i18n.js', 'config.js',
  'logo.svg', 'lock.svg', 'fonts/Head-Latin.woff2', 'fonts/Head-Greek.woff2', 'fonts/Text-latin-400.woff2', 'fonts/Text-greek-400.woff2', 'fonts/Text-latin-700.woff2', 'fonts/Text-greek-700.woff2',
  'singles.json'];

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
  var isData = /singles\.json$/.test(url.pathname);
  var fetchReq = new Request(req.url, { cache: isData ? 'no-store' : 'no-cache' });
  e.respondWith(fetch(fetchReq).then(function (res) {
    if (res && res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
    return res;
  }).catch(function () {
    return caches.match(req, { ignoreSearch: true }).then(function (hit) { return hit || Response.error(); });
  }));
});
