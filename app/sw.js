/*
 * StockSwap — Service Worker.
 * Оболочка приложения, шрифты, превью фото и модель распознавания вещей кэшируются при установке —
 * приложение открывается и сканирует без сети.
 * Страницы: сначала сеть, при офлайне — кэш. Статика: сначала кэш, затем сеть с докэшированием.
 * При изменении файлов увеличьте VERSION.
 */
var VERSION = 'ss-v9';
var CORE = VERSION + '-core';
var RUNTIME = VERSION + '-runtime';

var SHELL = [
    './',
    'index.html',
    'styles.css',
    'app.js',
    'data.js',
    'ai.js',
    'ai-net.js',
    'ai-worker.js',
    'qr.js',
    'manifest.webmanifest',
    'icons/icon-192.png',
    'icons/icon-512.png',
    'icons/icon-maskable-512.png',
    'icons/apple-touch-icon.png',
    'icons/favicon-32.png',
    'icons/icon-96.png',
    '../assets/fonts/inter-cyrillic-400-normal.woff2',
    '../assets/fonts/inter-cyrillic-500-normal.woff2',
    '../assets/fonts/inter-cyrillic-600-normal.woff2',
    '../assets/fonts/inter-latin-400-normal.woff2',
    '../assets/fonts/inter-latin-500-normal.woff2',
    '../assets/fonts/inter-latin-600-normal.woff2',
    '../assets/fonts/inter-latin-ext-400-normal.woff2',
    '../assets/fonts/inter-latin-ext-500-normal.woff2',
    '../assets/fonts/inter-latin-ext-600-normal.woff2',
    '../assets/fonts/oswald-cyrillic-500-normal.woff2',
    '../assets/fonts/oswald-latin-500-normal.woff2',
    '../assets/fonts/oswald-latin-ext-500-normal.woff2'
];
/* Модель распознавания (~3 МБ). Кэшируется отдельно: если не скачалась, загрузится при первом скане. */
var MODEL = ['model/model.json', 'model/model.bin'];
var IMAGES = [
    '../assets/img/arch-coat-s.webp',
    '../assets/img/arch-jeans-s.webp',
    '../assets/img/arch-knit-s.webp',
    '../assets/img/banner-s.webp',
    '../assets/img/cat-bags-s.webp',
    '../assets/img/cat-jeans-s.webp',
    '../assets/img/cat-knit-s.webp',
    '../assets/img/cat-outer-s.webp',
    '../assets/img/cat-shoes-s.webp',
    '../assets/img/cat-tees-s.webp',
    '../assets/img/drop-hoodie-s.webp',
    '../assets/img/drop-shirt-s.webp',
    '../assets/img/drop-skirt-s.webp',
    '../assets/img/drop-trench-s.webp',
    '../assets/img/ex-bag-s.webp',
    '../assets/img/ex-blouse-s.webp',
    '../assets/img/ex-sweatshirt-s.webp',
    '../assets/img/ex-tote-s.webp',
    '../assets/img/ex-turtleneck-s.webp',
    '../assets/img/onb-2-s.webp',
    '../assets/img/onb-3-s.webp',
    '../assets/img/sell-s.webp',
    '../assets/img/shelf-backpack-d-s.webp',
    '../assets/img/shelf-backpack-s.webp',
    '../assets/img/shelf-bomber-d-s.webp',
    '../assets/img/shelf-bomber-s.webp',
    '../assets/img/shelf-denimdress-d-s.webp',
    '../assets/img/shelf-denimdress-s.webp',
    '../assets/img/shelf-dotshirt-d-s.webp',
    '../assets/img/shelf-dotshirt-s.webp',
    '../assets/img/shelf-joggers-d-s.webp',
    '../assets/img/shelf-joggers-s.webp',
    '../assets/img/shelf-jumpsuit-d-s.webp',
    '../assets/img/shelf-jumpsuit-s.webp',
    '../assets/img/shelf-leather-d-s.webp',
    '../assets/img/shelf-leather-s.webp',
    '../assets/img/shelf-poncho-d-s.webp',
    '../assets/img/shelf-poncho-s.webp',
    '../assets/img/shelf-shorts-d-s.webp',
    '../assets/img/shelf-shorts-s.webp',
    '../assets/img/shelf-tee-d-s.webp',
    '../assets/img/shelf-tee-s.webp',
    '../assets/img/shelf-tote-d-s.webp',
    '../assets/img/shelf-tote-s.webp',
    '../assets/img/story-howto-s.webp',
    '../assets/img/story-shelf-s.webp',
    '../assets/img/story-store-s.webp'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CORE).then(function (cache) {
      // cache: 'reload' — берём свежие файлы с сервера, а не из HTTP-кэша браузера.
      var fresh = function (url) { return new Request(url, { cache: 'reload' }); };
      return cache.addAll(SHELL.map(fresh)).then(function () {
        // Фото не должны срывать установку: кэшируем по одному и игнорируем ошибки.
        return Promise.all(MODEL.concat(IMAGES).map(function (url) {
          return cache.add(fresh(url)).catch(function () { return null; });
        }));
      });
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf(VERSION) !== 0; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CORE).then(function (c) { c.put('index.html', copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match('index.html');
        });
      })
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          var copy = res.clone();
          caches.open(RUNTIME).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});
