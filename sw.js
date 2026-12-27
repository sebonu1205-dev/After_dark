"use strict";
/* AFTER DARK コントローラー PWA 用 Service Worker
   置き場所がルート（GitHub Pages）でも assets/ でも動くよう、
   アプリのルートを registration.scope から割り出す。
   コントローラー画面（index.html）と必要素材をキャッシュし、
   オフラインでもアイコンから起動できるようにする。 */
const CACHE = "after-dark-pad-v1";
const SCOPE = self.registration.scope;
const ROOT = SCOPE.endsWith("/assets/") ? SCOPE.slice(0, -"assets/".length) : SCOPE;
const PRECACHE = [
  "index.html",
  "assets/fonts/dotgothic16.woff2",
  "assets/qrcode.min.js",
  "assets/manifest.webmanifest",
  "assets/pwa/icon-192.png",
  "assets/pwa/icon-512.png",
  "assets/pwa/icon-maskable-512.png",
].map((p) => ROOT + p);

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) =>
      Promise.all(PRECACHE.map((u) => c.add(u).catch(() => {})))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // MQTT中継など外部通信は素通し

  if (req.mode === "navigate") {
    // 画面遷移はネット優先、オフライン時はキャッシュしたコントローラーを出す
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(ROOT + "index.html", copy));
          return res;
        })
        .catch(() =>
          caches.match(ROOT + "index.html", { ignoreSearch: true })
            .then((hit) => hit || caches.match(req, { ignoreSearch: true }))
        )
    );
    return;
  }

  // 素材はキャッシュ優先＋裏で更新（フォント・画像・ライブラリ）
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
