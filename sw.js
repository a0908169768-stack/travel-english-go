/* Travel English GO — offline shell.
   Asset URLs are resolved against this script, so a GitHub Pages
   project site such as /travel-english-go/ caches its own files only. */
var CACHE = "teg-static-2";
var RELATIVE = [
  "./",
  "./index.html",
  "./css/app.css",
  "./js/engine.js",
  "./js/app.js",
  "./js/data-scenarios.js",
  "./js/data-vocab.js",
  "./js/data-extra.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./icons/icon-maskable-512.png"
];

function scopeBase() {
  return new URL("./", self.location);
}

function abs(path) {
  return new URL(path, scopeBase()).href;
}

var ASSETS = RELATIVE.map(abs);

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== CACHE;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  var base = scopeBase();
  if (url.origin !== base.origin || url.pathname.indexOf(base.pathname) !== 0) return;
  event.respondWith(
    fetch(req).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (cache) {
          cache.put(req, copy);
        });
      }
      return res;
    }).catch(function () {
      return caches.match(req).then(function (cached) {
        return cached || caches.match(abs("./index.html"));
      });
    })
  );
});
