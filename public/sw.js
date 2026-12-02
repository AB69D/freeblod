// Minimal service worker: installable PWA + offline fallback page only.
// Private data (API / donor phones) is never cached.
//
// v3 FIX: আগের ভার্সনে মোবাইল ডাটায় একবার fetch ফেইল করলেই (স্লো/ব্লিপ) "ইন্টারনেট নেই" পেজ দেখাত,
// অথচ ফোন/পিসিতে নেট ছিল। এখন: অনলাইন থাকলে ৩ বার রিট্রাই করে, তারপরও না হলে তবেই fallback পেজ,
// আর fallback পেজ নিজে থেকে বারবার চেষ্টা করে সাইটে ফিরে যায়।
const CACHE = "fbb-shell-v4";
const OFFLINE = "/offline.html";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function loadPage(request) {
  const tries = self.navigator && self.navigator.onLine === false ? 1 : 3;
  for (let i = 0; i < tries; i++) {
    try {
      return await fetch(request);
    } catch (_) {
      if (i < tries - 1) await sleep(1500);
    }
  }
  return (await caches.match(OFFLINE)) || Response.error();
}

self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") e.respondWith(loadPage(e.request));
});
